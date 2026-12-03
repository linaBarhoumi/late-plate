import { expect, test } from '@playwright/test';

test('keeps live Explore browsing intact without loading a 3D food model', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const listingRequests: URL[] = [];
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/listings')) listingRequests.push(new URL(request.url()));
    if (request.url().includes('/assets/models/')) modelRequests.push(request.url());
  });
  await page.goto('/explore');
  await expect(page.getByRole('heading', { name: /find your next good thing/i })).toBeVisible();
  await expect(page.getByRole('search').getByRole('searchbox')).toBeVisible();
  await expect(page.getByRole('heading', { name: /the good things are still here/i })).toHaveCount(0);
  await expect.poll(() => listingRequests.length).toBeGreaterThan(0);
  await expect(page.locator('.listing-card--explore, .state-card').first()).toBeVisible({ timeout: 25_000 });

  const search = page.getByRole('search').getByRole('searchbox');
  await search.fill('bread');
  await expect.poll(() => listingRequests.some((url) => url.searchParams.get('search') === 'bread'), { timeout: 10_000 }).toBe(true);
  await page.locator('.category-chip').filter({ hasText: 'Bakery' }).click();
  await expect.poll(() => listingRequests.some((url) => url.searchParams.get('category') === 'bakery'), { timeout: 10_000 }).toBe(true);
  await page.locator('.filter-toggle').click();
  await page.getByLabel('Sort offers').selectOption('price_asc');
  await expect.poll(() => listingRequests.some((url) => url.searchParams.get('sort') === 'price_asc'), { timeout: 10_000 }).toBe(true);

  await expect(page.locator('app-three-asset-showcase, .explore-model, canvas')).toHaveCount(0);
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator('.web-layout').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  }
  await page.waitForTimeout(300);
  expect(modelRequests).toEqual([]);
});
