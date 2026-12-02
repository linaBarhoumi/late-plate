import { expect, test } from '@playwright/test';

test.use({
  launchOptions: {
    args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  },
});

test('keeps live Explore browsing intact and loads the interactive lamb model on demand', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const listingRequests: URL[] = [];
  const listingResponses: number[] = [];
  const lambResponses: number[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/listings')) listingRequests.push(new URL(request.url()));
  });
  page.on('response', (response) => {
    if (response.url().includes('/listings')) listingResponses.push(response.status());
    if (response.url().endsWith('/optimized/banquet-lamb-ribs-2k.glb')) lambResponses.push(response.status());
  });

  await page.goto('/explore');
  await expect(page.getByRole('heading', { name: /find your next good thing/i })).toBeVisible();
  await expect(page.getByRole('search').getByRole('searchbox')).toBeVisible();
  await expect(page.getByRole('heading', { name: /the good things are still here/i })).toHaveCount(0);
  await expect(page.locator('.listing-card--explore').first()).toBeVisible({ timeout: 25_000 });
  await expect.poll(() => listingRequests.length).toBeGreaterThan(0);
  await expect.poll(() => listingResponses.length).toBeGreaterThan(0);
  expect(listingResponses[0]).toBe(200);

  const search = page.getByRole('search').getByRole('searchbox');
  await search.fill('bread');
  await expect.poll(() => listingRequests.some((url) => url.searchParams.get('search') === 'bread'), { timeout: 10_000 }).toBe(true);
  await page.locator('.category-chip').filter({ hasText: 'Bakery' }).click();
  await expect.poll(() => listingRequests.some((url) => url.searchParams.get('category') === 'bakery'), { timeout: 10_000 }).toBe(true);
  await page.locator('.filter-toggle').click();
  await page.getByLabel('Sort offers').selectOption('price_asc');
  await expect.poll(() => listingRequests.some((url) => url.searchParams.get('sort') === 'price_asc'), { timeout: 10_000 }).toBe(true);

  const canvas = page.locator('.scene-frame--explore canvas');
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => lambResponses.length, { timeout: 45_000 }).toBeGreaterThan(0);
  expect(lambResponses[0]).toBe(200);
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  const reducedMotionFrame = await canvas.screenshot();
  await page.waitForTimeout(350);
  expect((await canvas.screenshot()).equals(reducedMotionFrame)).toBe(true);
  const before = await canvas.screenshot();
  const x = bounds!.x + bounds!.width / 2;
  const y = bounds!.y + bounds!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 110, y + 24, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  expect((await canvas.screenshot()).equals(before)).toBe(false);

  const touchBefore = await canvas.screenshot();
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x, y }] });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ id: 1, x: x + bounds!.width * 0.12, y: y + 8 }],
  });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(100);
  expect((await canvas.screenshot()).equals(touchBefore)).toBe(false);
  await touch.detach();

  const keyboardBefore = await canvas.screenshot();
  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(100);
  expect((await canvas.screenshot()).equals(keyboardBefore)).toBe(false);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.explore-intro')).toBeVisible();
  expect(await page.locator('.web-layout').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});

test('keeps Explore usable when the lamb model cannot load', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/optimized/banquet-lamb-ribs-2k.glb', (route) => route.abort());
  await page.goto('/explore');
  await expect(page.getByRole('alert').getByText('A closer look at what’s on offer.')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.listing-card--explore').first()).toBeVisible({ timeout: 20_000 });
});

test('keeps Explore usable when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, contextId: string, ...args: unknown[]) {
      if (contextId.startsWith('webgl')) return null;
      return Reflect.apply(originalGetContext, this, [contextId, ...args]) as RenderingContext | null;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto('/explore');
  await expect(page.getByRole('alert').getByText('A closer look at what’s on offer.')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.listing-card--explore').first()).toBeVisible({ timeout: 20_000 });
});

test('defers the GLB until its placeholder is visible and pauses frames offscreen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 200 });
  await page.addInitScript(() => {
    const nativeRequestAnimationFrame = window.requestAnimationFrame.bind(window);
    (window as Window & { __lpFrameRequests?: number }).__lpFrameRequests = 0;
    window.requestAnimationFrame = (callback: FrameRequestCallback) => {
      const stats = window as Window & { __lpFrameRequests?: number };
      stats.__lpFrameRequests = (stats.__lpFrameRequests ?? 0) + 1;
      return nativeRequestAnimationFrame(callback);
    };
  });
  const lambResponses: number[] = [];
  page.on('response', (response) => {
    if (response.url().endsWith('/optimized/banquet-lamb-ribs-2k.glb')) lambResponses.push(response.status());
  });

  await page.goto('/explore');
  const model = page.locator('.explore-model');
  expect(await model.evaluate((element) => element.getBoundingClientRect().top > innerHeight)).toBe(true);
  await page.waitForTimeout(400);
  expect(lambResponses).toEqual([]);

  await model.scrollIntoViewIfNeeded();
  await expect.poll(() => lambResponses.length, { timeout: 20_000 }).toBeGreaterThan(0);
  expect(lambResponses[0]).toBe(200);
  await page.waitForTimeout(250);
  await page.locator('.web-layout').evaluate((element: HTMLElement) => element.scrollTo({ top: element.scrollHeight, behavior: 'instant' }));
  await expect.poll(() => model.evaluate((element) => element.getBoundingClientRect().bottom < 0)).toBe(true);
  await page.waitForTimeout(500);
  const pausedAt = await page.evaluate(() => (window as Window & { __lpFrameRequests?: number }).__lpFrameRequests ?? 0);
  await page.waitForTimeout(450);
  const stillPaused = await page.evaluate(() => (window as Window & { __lpFrameRequests?: number }).__lpFrameRequests ?? 0);
  expect(stillPaused).toBe(pausedAt);

  await model.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const resumedAt = await page.evaluate(() => (window as Window & { __lpFrameRequests?: number }).__lpFrameRequests ?? 0);
  expect(resumedAt).toBeGreaterThan(stillPaused);
});
