import type { Page } from '@playwright/test';

export async function mockBackendHealth(page: Page): Promise<void> {
  await page.route('http://localhost:3000/api/health', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"ok"}' }),
  );
}
