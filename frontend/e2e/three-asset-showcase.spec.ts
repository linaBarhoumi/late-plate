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

test('loads the three embedded GLB models and rotates them independently', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/prototype/3d-assets');

  await expect(page.getByRole('heading', { name: /good things/i })).toBeVisible();
  for (const id of ['croissant', 'broccoli', 'grocery-bag']) {
    await expect(page.locator(`[data-model-id="${id}"]`)).toHaveAttribute('data-model-status', 'loaded');
  }

  const canvas = page.locator('.scene-canvas');
  await expect(canvas).toBeVisible();
  const hasWebGlContext = await canvas.evaluate((element) => {
    const target = element as HTMLCanvasElement;
    return Boolean(target.getContext('webgl2') || target.getContext('webgl'));
  });
  expect(hasWebGlContext).toBe(true);
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  const leftCrop = { x: bounds!.x, y: bounds!.y, width: bounds!.width / 3, height: bounds!.height };
  const beforeLeftRotation = await page.screenshot({ clip: leftCrop });
  await page.getByRole('button', { name: 'Rotate Butter croissant right' }).click();
  await page.waitForTimeout(100);
  const afterLeftRotation = await page.screenshot({ clip: leftCrop });
  expect(afterLeftRotation.equals(beforeLeftRotation)).toBe(false);

  const middleCrop = {
    x: bounds!.x + bounds!.width / 3,
    y: bounds!.y,
    width: bounds!.width / 3,
    height: bounds!.height,
  };
  const beforeMiddleRotation = await page.screenshot({ clip: middleCrop });
  await page.getByRole('button', { name: 'Rotate Green broccoli right' }).click();
  await page.waitForTimeout(100);
  const afterMiddleRotation = await page.screenshot({ clip: middleCrop });
  expect(afterMiddleRotation.equals(beforeMiddleRotation)).toBe(false);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('supports mobile touch rotation and keeps the showcase within the viewport', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/prototype/3d-assets');
  await expect(page.locator('[data-model-id="croissant"]')).toHaveAttribute('data-model-status', 'loaded');
  await expect(page.locator('[data-model-id="broccoli"]')).toHaveAttribute('data-model-status', 'loaded');
  await expect(page.locator('[data-model-id="grocery-bag"]')).toHaveAttribute('data-model-status', 'loaded');
  const canvas = page.locator('.scene-canvas');
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  const before = await canvas.screenshot();
  const touch = await page.context().newCDPSession(page);
  const x = bounds!.x + bounds!.width / 2;
  const y = bounds!.y + bounds!.height * 0.66;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x, y }] });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ id: 1, x: x + bounds!.width * 0.12, y: y + 10 }],
  });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(100);
  const after = await canvas.screenshot();
  await touch.detach();
  expect(after.equals(before)).toBe(false);

  const layout = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth,
    canvasWidth: document.querySelector('.scene-canvas')?.getBoundingClientRect().width ?? 0,
  }));
  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.canvasWidth).toBeLessThanOrEqual(layout.viewportWidth);
});

test('shows a per-model loading error and retries the failed GLB', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 900 });
  let broccoliRequests = 0;
  await page.route('**/green-broccoli-head.glb', async (route) => {
    broccoliRequests += 1;
    if (broccoliRequests === 1) await route.abort();
    else await route.continue();
  });
  await page.goto('/prototype/3d-assets');

  const broccoli = page.locator('[data-model-id="broccoli"]');
  await expect(broccoli).toHaveAttribute('data-model-status', 'error');
  await expect(broccoli.getByRole('alert')).toHaveText('This model could not be loaded.');
  await broccoli.getByRole('button', { name: 'Retry Green broccoli' }).click();
  await expect(broccoli).toHaveAttribute('data-model-status', 'loaded');
  expect(broccoliRequests).toBe(2);
});

test('shows an accessible fallback when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, contextId: string, ...args: unknown[]) {
      if (contextId.startsWith('webgl')) return null;
      return Reflect.apply(originalGetContext, this, [contextId, ...args]) as RenderingContext | null;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto('/prototype/3d-assets');
  await expect(page.locator('.webgl-fallback[role="alert"]')).toContainText('This study needs WebGL.');
  await expect(page.locator('.scene-canvas')).toHaveCount(0);
});
