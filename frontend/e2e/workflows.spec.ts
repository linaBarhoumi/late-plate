import { expect, test } from '@playwright/test';

const token = 'late-plate-e2e-token';
const clientUser = { id: 'client-e2e', email: 'client@example.test', fullName: 'E2E Client', phone: null, role: 'client', createdAt: '2026-01-01T00:00:00.000Z' };
const merchantUser = { ...clientUser, id: 'merchant-e2e', role: 'merchant' };
const courierUser = { ...clientUser, id: 'courier-e2e', role: 'courier' };

async function authenticate(page: import('@playwright/test').Page, user: object): Promise<void> {
  await page.addInitScript((accessToken) => localStorage.setItem('late-plate.access-token', accessToken), token);
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 200, json: user }));
}

test('client books multiple items for delivery and cash using the server order summary', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await authenticate(page, clientUser);
  const offer = {
    id: 'offer-e2e', type: 'surprise_basket', title: 'Rescue basket', description: 'Fresh food', price: 5, originalPrice: 10,
    quantityAvailable: 4, pickupTime: '17:00–19:00', pickupStart: '2026-12-02T17:00:00Z', pickupEnd: '2026-12-02T19:00:00Z',
    diet: null, imageUrl: null, status: 'active', isAvailable: true, createdAt: '2026-12-01T10:00:00Z',
    shop: { id: 'shop-e2e', name: 'Green Bakery', description: null, category: 'Bakery', address: '2 Market Street', imageUrl: null, latitude: null, longitude: null },
  };
  await page.route('**/api/offers/offer-e2e', (route) => route.fulfill({ status: 200, json: offer }));
  let payload: Record<string, unknown> | undefined;
  await page.route('**/api/reservations', async (route) => {
    if (route.request().method() === 'POST') {
      payload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({ status: 201, json: {
        id: 'reservation-e2e', quantity: 2, unitPrice: 5, totalPrice: 10, status: 'PENDING', fulfillmentType: 'delivery',
        createdAt: '2026-12-01T12:00:00Z', paymentMethod: 'cash', deliveryFee: 1.25, amountToPay: 11.25,
        payment: { method: 'cash', status: 'pending', amount: 11.25, paidAt: null },
        delivery: { status: 'requested', address: '12 Main Street', fee: 1.25 },
        client: { id: clientUser.id, fullName: clientUser.fullName }, offer: { id: offer.id, title: offer.title, pickupStart: offer.pickupStart, pickupEnd: offer.pickupEnd, shop: { id: 'shop-e2e', name: 'Green Bakery' } },
      } });
      return;
    }
    await route.fulfill({ status: 200, json: [] });
  });

  await page.goto('/offers/offer-e2e');
  await page.getByLabel('Quantity').fill('2');
  await page.getByLabel('Delivery', { exact: true }).check();
  await page.getByLabel('Delivery address').fill('12 Main Street');
  await page.getByRole('button', { name: 'Reserve 2 items' }).click();
  await page.getByRole('button', { name: 'Confirm reservation' }).click();
  await expect(page.getByText('Reservation confirmed', { exact: true })).toBeVisible();
  await expect(page.locator('.order-summary p').filter({ hasText: 'Basket total' })).toContainText('TND10');
  await expect(page.locator('.order-summary p').filter({ hasText: 'Delivery fee' })).toContainText('TND1.25');
  await expect(page.locator('.order-summary p').filter({ hasText: 'Total amount to pay' })).toContainText('TND11.25');
  expect(payload).toEqual({ offerId: offer.id, quantity: 2, fulfillmentType: 'delivery', paymentMethod: 'cash', deliveryAddress: '12 Main Street' });
});

test('merchant cannot complete a confirmed delivery reservation', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await authenticate(page, merchantUser);
  await page.route('**/api/reservations', (route) => route.fulfill({ status: 200, json: [{
    id: 'reservation-delivery', quantity: 1, unitPrice: 6, totalPrice: 6, status: 'CONFIRMED', fulfillmentType: 'delivery',
    createdAt: '2026-12-01T09:00:00Z', payment: { method: 'cash', status: 'pending', amount: 7.25, paidAt: null },
    delivery: { status: 'assigned', address: '12 Main Street', fee: 1.25 }, client: { id: 'client-1', fullName: 'Alex Client' },
    offer: { id: 'offer-1', title: 'Soup bundle', pickupStart: '2026-12-02T17:00:00Z', pickupEnd: '2026-12-02T18:00:00Z', shop: { id: 'shop-1', name: 'Green Kitchen' } },
  }] }));
  await page.goto('/merchant/reservations');
  await expect(page.getByRole('heading', { name: 'Soup bundle' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark completed' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cancel reservation' })).toBeVisible();
});

test('courier accepts, picks up, and completes a delivery', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await authenticate(page, courierUser);
  let status: 'requested' | 'assigned' | 'picked_up' | 'delivered' = 'requested';
  const delivery = () => ({
    id: 'delivery-e2e', status, deliveryAddress: '12 Main Street', deliveryFee: 1.25, reservationId: 'reservation-1', quantity: 2,
    offerTitle: 'Bakery box', pickupStart: '2026-12-02T17:00:00Z', pickupEnd: '2026-12-02T19:00:00Z', shopId: 'shop-1',
    shopName: 'Green Bakery', shopAddress: '2 Market Street', paymentMethod: 'cash', amountToCollect: status === 'delivered' ? null : 11.25,
    clientName: status === 'requested' ? null : 'Alex Customer', clientPhone: status === 'requested' ? null : '555-0100',
    createdAt: '2026-12-01T12:00:00Z', pickedUpAt: status === 'picked_up' || status === 'delivered' ? '2026-12-02T17:15:00Z' : null,
    deliveredAt: status === 'delivered' ? '2026-12-02T18:00:00Z' : null,
  });
  await page.route('**/api/deliveries/available', (route) => route.fulfill({ status: 200, json: status === 'requested' ? [delivery()] : [] }));
  await page.route('**/api/deliveries/mine', (route) => route.fulfill({ status: 200, json: status === 'requested' ? [] : [delivery()] }));
  await page.route('**/api/deliveries/delivery-e2e/**', async (route) => {
    const action = new URL(route.request().url()).pathname.split('/').pop();
    if (action === 'accept') status = 'assigned';
    if (action === 'pickup') status = 'picked_up';
    if (action === 'deliver') status = 'delivered';
    await route.fulfill({ status: 200, json: delivery() });
  });

  await page.goto('/courier/available');
  await expect(page.getByText('Bakery box')).toBeVisible();
  await page.getByRole('button', { name: 'Accept delivery' }).click();
  await expect(page.getByText('No deliveries available right now')).toBeVisible();
  await page.locator('app-courier-available').getByRole('link', { name: 'My Deliveries' }).click();
  await expect(page.getByText('Alex Customer')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm pickup' }).click();
  const pickupProgress = page.getByRole('list', { name: 'Delivery progress: Picked up' });
  await expect(pickupProgress.locator('[aria-current="step"]')).toHaveText('Picked up');
  await page.getByRole('button', { name: 'Confirm delivery' }).click();
  await page.locator('ion-alert button.alert-button-role-confirm').click();
  await expect(page.locator('app-courier-mine .feedback.success')).toHaveText('Delivery completed.');
  await expect(page.locator('.delivery-card .status-badge')).toHaveText('Delivered');
});
