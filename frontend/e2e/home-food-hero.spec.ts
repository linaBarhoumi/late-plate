import { expect, test } from '@playwright/test';

test.use({
  launchOptions: {
    args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  },
});

async function openHomeHero(page: import('@playwright/test').Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/home');
  await expect(page.locator('.home-hero-mode canvas')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.cover-actions').getByRole('link', { name: 'Explore offers', exact: false })).toBeVisible();
}

test('keeps Home content, live offer states, category filters, and Explore navigation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/home');
  for (const id of ['market-intro-title', 'how-it-works', 'featured-title', 'category-title', 'mission-title', 'closing-title']) {
    await expect(page.locator(`#${id}`)).toBeVisible();
  }

  const offerResultCount = async () =>
    (await page.locator('.featured-grid app-listing-card').count()) +
    (await page.locator('.featured-section .editorial-state').count());
  await expect.poll(offerResultCount, { timeout: 20_000 }).toBeGreaterThan(0);
  expect(await page.locator('.featured-grid app-listing-card').count()).toBeLessThanOrEqual(3);

  const bakeryLink = page.locator('.category-tile--bakery');
  expect(await bakeryLink.evaluate((element) => new URL((element as HTMLAnchorElement).href).searchParams.get('category'))).toBe('bakery');
  await page.setViewportSize({ width: 768, height: 1024 });
  expect(await page.locator('.web-layout').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.setViewportSize({ width: 412, height: 915 });
  expect(await page.locator('.web-layout').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.locator('.cover-actions').getByRole('link', { name: 'Explore offers', exact: false }).click();
  await expect(page).toHaveURL(/\/explore$/);
});

test('loads the selected pepper and baguette assets on Home', async ({ page }) => {
  const loadedModels: string[] = [];
  page.on('response', (response) => {
    if (response.ok() && response.url().includes('/assets/models/')) loadedModels.push(response.url());
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openHomeHero(page);
  await expect.poll(() => loadedModels.some((url) => url.endsWith('/red_bell_pepper_uhriag3va_high.glb'))).toBe(true);

  await page.locator('.intro-image').scrollIntoViewIfNeeded();
  await expect(page.locator('.home-scene-mode canvas')).toHaveCount(2, { timeout: 20_000 });
  await expect.poll(() => loadedModels.some((url) => url.endsWith('/baguette-bread.glb'))).toBe(true);
  const bakeryCanvas = page.locator('.home-scene-mode canvas').nth(1);
  const bakeryBounds = await bakeryCanvas.boundingBox();
  expect(bakeryBounds).not.toBeNull();
  await page.waitForTimeout(150);
  const baguetteBefore = await bakeryCanvas.screenshot();
  await page.mouse.move(bakeryBounds!.x + bakeryBounds!.width * 0.5, bakeryBounds!.y + bakeryBounds!.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(bakeryBounds!.x + bakeryBounds!.width * 0.68, bakeryBounds!.y + bakeryBounds!.height * 0.52, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  expect((await bakeryCanvas.screenshot()).equals(baguetteBefore)).toBe(false);
  expect(await page.locator('.web-layout').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});

test('supports mouse and touch rotation on the Home pepper', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openHomeHero(page);
  const canvas = page.locator('.home-hero-mode canvas');
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  await page.waitForTimeout(150);
  const beforeMouse = await canvas.screenshot();
  const centerX = bounds!.x + bounds!.width * 0.52;
  const centerY = bounds!.y + bounds!.height * 0.5;
  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX + 140, centerY + 50, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  const afterMouse = await canvas.screenshot();
  expect(afterMouse.equals(beforeMouse)).toBe(false);

  const touch = await page.context().newCDPSession(page);
  const beforeTouch = await canvas.screenshot();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: centerX, y: centerY }] });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ id: 1, x: centerX - 110, y: centerY + 22 }],
  });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(100);
  expect((await canvas.screenshot()).equals(beforeTouch)).toBe(false);
  await touch.detach();

  const beforeKeyboard = await canvas.screenshot();
  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(100);
  expect((await canvas.screenshot()).equals(beforeKeyboard)).toBe(false);
});

test('animates both Home models while preserving manual rotation during a drag', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const pepperLoaded = page.waitForResponse((response) => response.url().endsWith('/red_bell_pepper_uhriag3va_high.glb') && response.ok());
  await page.goto('/home');
  const pepperCanvas = page.locator('.home-hero-mode canvas');
  await expect(pepperCanvas).toBeVisible({ timeout: 20_000 });
  await pepperLoaded;
  await page.waitForTimeout(200);
  const initialPepper = await pepperCanvas.screenshot();
  await page.waitForTimeout(1200);
  const movingPepper = await pepperCanvas.screenshot();
  expect(movingPepper.equals(initialPepper)).toBe(false);

  const pepperBounds = await pepperCanvas.boundingBox();
  expect(pepperBounds).not.toBeNull();
  const x = pepperBounds!.x + pepperBounds!.width * 0.52;
  const y = pepperBounds!.y + pepperBounds!.height * 0.5;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 55, y + 10, { steps: 4 });
  await expect(pepperCanvas).toHaveClass(/is-dragging/);
  await page.waitForTimeout(80);
  const heldPepper = await pepperCanvas.screenshot();
  await page.waitForTimeout(400);
  await expect(pepperCanvas).toHaveClass(/is-dragging/);
  const spinningDuringDrag = await pepperCanvas.screenshot();
  expect(spinningDuringDrag.equals(heldPepper)).toBe(false);
  await page.mouse.up();
  await page.waitForTimeout(100);
  expect((await pepperCanvas.screenshot()).equals(spinningDuringDrag)).toBe(false);

  const baguetteLoaded = page.waitForResponse((response) => response.url().endsWith('/baguette-bread.glb') && response.ok());
  await page.locator('.intro-image').scrollIntoViewIfNeeded();
  const baguetteCanvas = page.locator('.home-scene-mode canvas').nth(1);
  await expect(baguetteCanvas).toBeVisible({ timeout: 20_000 });
  await baguetteLoaded;
  await page.waitForTimeout(200);
  const baguetteMoving = await baguetteCanvas.screenshot();
  await page.waitForTimeout(1200);
  expect((await baguetteCanvas.screenshot()).equals(baguetteMoving)).toBe(false);
  expect(await page.locator('.web-layout').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});

test('reverses scroll motion without resetting manual rotation and honors reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await openHomeHero(page);
  const canvas = page.locator('.home-hero-mode canvas');
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  const x = bounds!.x + bounds!.width * 0.52;
  const y = bounds!.y + bounds!.height * 0.5;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y + 20, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  const manualPose = await canvas.screenshot();

  await page.locator('.web-layout').evaluate((element: HTMLElement) => element.scrollTo({ top: 420, behavior: 'instant' }));
  await page.waitForTimeout(100);
  expect((await canvas.screenshot()).equals(manualPose)).toBe(false);
  await page.locator('.web-layout').evaluate((element: HTMLElement) => element.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(150);
  expect(await page.locator('.web-layout').evaluate((element) => element.scrollTop)).toBe(0);
  const returnedToTop = await canvas.screenshot();
  await page.waitForTimeout(300);
  expect((await canvas.screenshot()).equals(returnedToTop)).toBe(true);
  expect(await page.locator('.web-layout').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});

test('shows a useful fallback when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/home');
  await expect(page.getByRole('alert').getByText('Good food, another story.')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.cover-actions').getByRole('link', { name: 'Explore offers', exact: false })).toBeVisible();
});

test('shows the hero fallback when the pepper GLB fails to load', async ({ page }) => {
  await page.route('**/assets/models/red_bell_pepper_uhriag3va_high.glb', (route) => route.abort());
  await page.goto('/home');
  await expect(page.getByRole('alert').getByText('Good food, another story.')).toBeVisible({ timeout: 20_000 });
});
