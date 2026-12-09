import { expect, test } from '@playwright/test';

import { mockBackendHealth } from './helpers/mock-backend-health';

test.use({
  launchOptions: {
    args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  },
});

test.beforeEach(async ({ page }) => {
  await mockBackendHealth(page);
});

test('renders the 3D aubergine and turns it with a mouse drag', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const failedResponses: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/prototype/3d-aubergine');

  await expect(page.getByRole('heading', { name: /aubergine/i })).toBeVisible();
  const canvas = page.locator('.scene-canvas');
  await expect(canvas).toBeVisible();
  const hasWebGlContext = await canvas.evaluate((element) => {
    const target = element as HTMLCanvasElement;
    return Boolean(target.getContext('webgl2') || target.getContext('webgl'));
  });
  expect(hasWebGlContext).toBe(true);

  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  const clip = { x: bounds!.x, y: bounds!.y, width: bounds!.width, height: bounds!.height };
  const beforeDrag = await page.screenshot({ clip });
  const startX = bounds!.x + bounds!.width / 2;
  const startY = bounds!.y + bounds!.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + bounds!.width * 0.28, startY + 24, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(350);
  const afterDrag = await page.screenshot({ clip });

  expect(afterDrag.equals(beforeDrag)).toBe(false);

  const beforeTouch = await page.screenshot({ clip });
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ id: 1, x: startX, y: startY }],
  });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ id: 1, x: startX - bounds!.width * 0.2, y: startY + 18 }],
  });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(350);
  const afterTouch = await page.screenshot({ clip });
  await touch.detach();

  expect(afterTouch.equals(beforeTouch)).toBe(false);
  expect(pageErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('keeps the model and controls within a mobile viewport', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/prototype/3d-aubergine');
  const canvas = page.locator('.scene-canvas');
  await expect(canvas).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reset view' })).toBeVisible();

  const layout = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth,
    canvasWidth: document.querySelector('.scene-canvas')?.getBoundingClientRect().width ?? 0,
  }));
  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.canvasWidth).toBeLessThanOrEqual(layout.viewportWidth);
});
