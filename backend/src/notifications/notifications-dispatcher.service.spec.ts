import { DataSource } from 'typeorm';
import { OfferStatus } from '../offers/offer-status.enum';
import { UserRole } from '../users/user-role.enum';
import { NotificationType } from './notification-type.enum';
import { NotificationsDispatcher } from './notifications-dispatcher.service';
import { FirebasePushDeliveryService } from './firebase-push-delivery.service';

describe('NotificationsDispatcher', () => {
  const dataSource = { query: jest.fn() };
  const pushDelivery = { deliverCreatedNotifications: jest.fn() };
  const dispatcher = new NotificationsDispatcher(
    dataSource as unknown as DataSource,
    pushDelivery as unknown as FirebasePushDeliveryService,
  );

  beforeEach(() => {
    dataSource.query.mockReset();
    pushDelivery.deliverCreatedNotifications.mockReset();
  });

  it('creates one similar/general notification per active, opted-in client for an active offer', async () => {
    dataSource.query.mockResolvedValue(
      Array.from({ length: 7 }, (_, index) => ({
        id: `n${index}`,
        user_id: `u${index}`,
      })),
    );

    await expect(dispatcher.notifyNewOffer('offer-id')).resolves.toBe(7);
    expect(pushDelivery.deliverCreatedNotifications).toHaveBeenCalledTimes(1);

    const [sql, params] = dataSource.query.mock.calls[0];
    expect(sql).toContain('INSERT INTO notifications');
    expect(sql).toContain('favorites f');
    expect(sql).toContain('matched_favorites AS');
    expect(sql).not.toContain('similar AS');
    expect(sql).toContain('LOWER(fs.category) = LOWER(n.shop_category)');
    expect(sql).toContain('LOWER(fo.diet) = LOWER(n.diet)');
    expect(sql).toContain('u.is_active = true');
    expect(sql).toContain('u.notifications_enabled = true');
    expect(sql).toContain('owner.is_active = true');
    expect(sql).toContain('ON CONFLICT DO NOTHING');
    expect(params).toEqual([
      'offer-id',
      OfferStatus.ACTIVE,
      UserRole.CLIENT,
      NotificationType.SIMILAR_OFFER,
      NotificationType.NEW_OFFER,
    ]);
  });

  it('creates a new-shop notification for active, opted-in clients', async () => {
    dataSource.query.mockResolvedValue(
      Array.from({ length: 3 }, (_, index) => ({
        id: `n${index}`,
        user_id: `u${index}`,
      })),
    );

    await expect(dispatcher.notifyNewShop('shop-id')).resolves.toBe(3);
    expect(pushDelivery.deliverCreatedNotifications).toHaveBeenCalledTimes(1);

    const [sql, params] = dataSource.query.mock.calls[0];
    expect(sql).toContain('INSERT INTO notifications');
    expect(sql).toContain('owner.is_active = true');
    expect(sql).toContain('u.is_active = true');
    expect(sql).toContain('u.notifications_enabled = true');
    expect(sql).toContain('ON CONFLICT DO NOTHING');
    expect(params).toEqual([
      'shop-id',
      UserRole.CLIENT,
      NotificationType.NEW_SHOP,
    ]);
  });

  it('returns zero if the query inserts no notifications', async () => {
    dataSource.query.mockResolvedValue([]);

    await expect(dispatcher.notifyNewShop('shop-id')).resolves.toBe(0);
  });

  it('preserves successful in-app dispatch when push delivery throws', async () => {
    dataSource.query.mockResolvedValue([{ id: 'n1', user_id: 'u1' }]);
    pushDelivery.deliverCreatedNotifications.mockRejectedValue(
      new Error('firebase unavailable'),
    );
    await expect(dispatcher.notifyNewShop('shop-id')).resolves.toBe(1);
  });
});
