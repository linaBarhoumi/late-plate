import { expect, test } from '@playwright/test';

test('the root route redirects to the Late Plate home page', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/home$/);
  await expect(page).toHaveTitle('Late Plate');
  await expect(page.locator('.home-page')).toBeVisible();
  await expect(page.getByRole('heading', { name: /A little less waste/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /Explore today.s offers/i })).toBeVisible();
});

test('unknown routes show the not-found page when signed out', async ({ page }) => {
  await page.goto('/this-page-does-not-exist');

  await expect(page.getByRole('heading', { name: 'We couldn’t find that page.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Home' })).toHaveAttribute('href', '/home');
});

test('unknown routes show the not-found page when signed in', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('late-plate.access-token', 'e2e-auth-token'));
  await page.route('**/auth/me', (route) => route.fulfill({
    status: 200,
    json: { id: 'e2e-client', email: 'client@example.test', fullName: 'E2E Client', phone: null, role: 'client', createdAt: '2026-01-01T00:00:00.000Z' },
  }));
  await page.goto('/another-unknown-page');

  await expect(page.getByRole('heading', { name: 'We couldn’t find that page.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Home' })).toHaveAttribute('href', '/home');
});
