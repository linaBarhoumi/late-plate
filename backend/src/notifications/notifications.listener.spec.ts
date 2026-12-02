import { NotificationsDispatcher } from './notifications-dispatcher.service';
import { NotificationsListener } from './notifications.listener';

describe('NotificationsListener', () => {
  it('catches a notification failure so the event handler does not reject', async () => {
    const dispatcher = {
      notifyNewOffer: jest.fn().mockRejectedValue(new Error('database offline')),
      notifyNewShop: jest.fn(),
    };
    const listener = new NotificationsListener(
      dispatcher as unknown as NotificationsDispatcher,
    );

    await expect(listener.handleOfferCreated({ offerId: 'offer-id' })).resolves.toBeUndefined();
    expect(dispatcher.notifyNewOffer).toHaveBeenCalledWith('offer-id');
  });

  it('catches a new-shop notification failure', async () => {
    const dispatcher = {
      notifyNewOffer: jest.fn(),
      notifyNewShop: jest.fn().mockRejectedValue(new Error('database offline')),
    };
    const listener = new NotificationsListener(
      dispatcher as unknown as NotificationsDispatcher,
    );

    await expect(listener.handleShopCreated({ shopId: 'shop-id' })).resolves.toBeUndefined();
    expect(dispatcher.notifyNewShop).toHaveBeenCalledWith('shop-id');
  });
});
