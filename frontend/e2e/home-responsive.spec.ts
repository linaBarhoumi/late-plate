import { expect, test } from '@playwright/test';

test('keeps the Home layout within desktop, tablet, and mobile widths', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/home');
  await expect(page.locator('#cover-title')).toBeVisible();

  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1024 });
    await expect.poll(() => page.locator('.web-layout').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    const footerGrid = await page.locator('.footer-inner').evaluate((element) => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }));
    expect(footerGrid.scrollWidth).toBeLessThanOrEqual(footerGrid.clientWidth + 1);
  }
});
