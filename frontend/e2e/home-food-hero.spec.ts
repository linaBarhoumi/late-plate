import { expect, test } from '@playwright/test';

test('keeps Home content, live offer states, category filters, navigation, and responsive layouts', async ({ page }) => {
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
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator('.web-layout').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  }
  await page.locator('.cover-actions').getByRole('link', { name: 'Explore offers', exact: false }).click();
  await expect(page).toHaveURL(/\/explore$/);
});

test('shows the CSS grocery bag and restored bakery image without loading food models', async ({ page }) => {
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/assets/models/')) modelRequests.push(request.url());
  });

  await page.goto('/home');
  await expect(page.getByRole('img', { name: /paper grocery bag filled with fresh local produce/i })).toBeVisible();
  await expect(page.locator('.cover-actions').getByRole('link', { name: 'Explore offers', exact: false })).toBeVisible();
  await expect(page.locator('app-three-asset-showcase')).toHaveCount(0);
  await expect(page.locator('canvas')).toHaveCount(0);

  const bakeryImage = page.locator('.intro-image > img');
  await bakeryImage.scrollIntoViewIfNeeded();
  await expect(bakeryImage).toHaveAttribute('src', 'assets/home-hero-food.jpg');
  await expect.poll(() => bakeryImage.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  expect(await bakeryImage.evaluate((image) => getComputedStyle(image).objectFit)).toBe('cover');
  await page.waitForTimeout(300);
  expect(modelRequests).toEqual([]);
});
