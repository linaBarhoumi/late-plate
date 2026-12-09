import { expect, test, type Page } from '@playwright/test';

import { mockBackendHealth } from './helpers/mock-backend-health';

test.use({
  launchOptions: {
    args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  },
});

test.beforeEach(async ({ page }) => {
  await mockBackendHealth(page);
});

async function scrollToSectionCenter(page: Page, selector: string): Promise<void> {
  await page.locator(selector).evaluate((element) => {
    const target = element as HTMLElement;
    const scroller = document.querySelector('.floating-world') as HTMLElement;
    scroller.scrollTo({
      top: target.offsetTop + target.offsetHeight / 2 - scroller.clientHeight / 2,
      behavior: 'instant',
    });
  });
  await page.waitForTimeout(120);
}

test('loads the shared floating world and reverses section choreography on scroll', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/prototype/floating-world');

  await expect(page.getByRole('heading', { name: /good things come around/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /the bakery is open/i })).toBeAttached();
  await expect(page.getByRole('heading', { name: /room for the good stuff/i })).toBeAttached();
  await expect(page.getByRole('heading', { name: /make room for more/i })).toBeAttached();
  await expect(page.getByText('3 of 9 models ready')).toBeVisible({ timeout: 20_000 });

  const canvas = page.locator('.world-canvas');
  await expect(canvas).toBeVisible();
  const hasWebGlContext = await canvas.evaluate((element) => {
    const target = element as HTMLCanvasElement;
    return Boolean(target.getContext('webgl2') || target.getContext('webgl'));
  });
  expect(hasWebGlContext).toBe(true);
  const heroFrame = await canvas.screenshot();

  await scrollToSectionCenter(page, '#bakery');
  await expect(page.getByText('6 of 9 models ready')).toBeVisible({ timeout: 10_000 });
  const bakeryFrame = await canvas.screenshot();
  expect(bakeryFrame.equals(heroFrame)).toBe(false);
  await scrollToSectionCenter(page, '#grocery');
  await expect(page.getByText('7 of 9 models ready')).toBeVisible({ timeout: 10_000 });
  await scrollToSectionCenter(page, '#food');
  await expect(page.getByText('All 9 models ready')).toBeVisible({ timeout: 10_000 });

  await page
    .locator('.floating-world')
    .evaluate((element) => (element as HTMLElement).scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(150);
  const topFrame = await canvas.screenshot();
  await scrollToSectionCenter(page, '#bakery');
  const fullBakeryFrame = await canvas.screenshot();
  await scrollToSectionCenter(page, '#grocery');
  await scrollToSectionCenter(page, '#bakery');
  const returnedBakeryFrame = await canvas.screenshot();
  expect(returnedBakeryFrame.equals(fullBakeryFrame)).toBe(true);
  await page
    .locator('.floating-world')
    .evaluate((element) => (element as HTMLElement).scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(120);
  const returnedTopFrame = await canvas.screenshot();
  expect(returnedTopFrame.equals(topFrame)).toBe(true);

  const boxes = await page.evaluate(() => {
    const title = document.querySelector('#hero-title')!.getBoundingClientRect();
    const navigation = document.querySelector('.section-nav')!.getBoundingClientRect();
    const caption = document.querySelector('#hero .section-caption')!.getBoundingClientRect();
    const status = document.querySelector('.world-status')!.getBoundingClientRect();
    return { title, navigation, caption, status, viewportWidth: document.documentElement.clientWidth };
  });
  expect(boxes.title.left).toBeGreaterThanOrEqual(0);
  expect(boxes.title.right).toBeLessThanOrEqual(boxes.viewportWidth);
  expect(boxes.title.bottom).toBeLessThan(boxes.caption.top);
  expect(boxes.navigation.bottom).toBeLessThan(boxes.title.top);
  expect(boxes.status.right).toBeLessThan(boxes.caption.left);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('keeps mobile scrolling natural and prevents horizontal overflow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/prototype/floating-world');
  await expect(page.getByText('3 of 9 models ready')).toBeVisible({ timeout: 20_000 });
  const beforeScroll = await page.locator('.floating-world').evaluate((element) => (element as HTMLElement).scrollTop);
  const viewport = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const touch = await page.context().newCDPSession(page);
  const x = viewport.width - 18;
  const startY = viewport.height * 0.72;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x, y: startY }] });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ id: 1, x, y: startY - Math.min(160, viewport.height * 0.22) }],
  });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
  await expect
    .poll(() => page.locator('.floating-world').evaluate((element) => (element as HTMLElement).scrollTop), {
      timeout: 3000,
    })
    .toBeGreaterThan(beforeScroll);

  const layout = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    documentWidth: document.querySelector('.floating-world')?.scrollWidth ?? 0,
    scrollHeight: document.querySelector('.floating-world')?.scrollHeight ?? 0,
    viewportHeight: document.querySelector('.floating-world')?.clientHeight ?? 0,
    sectionCount: document.querySelectorAll('[data-world-section]').length,
  }));
  expect(layout.sectionCount).toBe(4);
  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.scrollHeight).toBeGreaterThan(layout.viewportHeight);
});

test('keeps the editorial page usable when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, contextId: string, ...args: unknown[]) {
      if (contextId.startsWith('webgl')) return null;
      return Reflect.apply(originalGetContext, this, [contextId, ...args]) as RenderingContext | null;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto('/prototype/floating-world');
  await expect(page.locator('.webgl-fallback[role="alert"]')).toContainText('This prototype needs WebGL.');
  await expect(page.getByRole('heading', { name: /good things come around/i })).toBeVisible();
  await expect(page.locator('.world-canvas')).toBeVisible();
});
