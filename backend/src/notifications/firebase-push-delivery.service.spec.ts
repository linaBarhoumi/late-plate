import { In, Repository } from 'typeorm';
import { NotificationDevice } from './notification-device.entity';
import { FirebaseMessagingProvider } from './firebase-messaging.provider';
import { FirebasePushDeliveryService } from './firebase-push-delivery.service';

describe('FirebasePushDeliveryService', () => {
  const devices = [
    { id: 'device-1', userId: 'user-1', token: 'token-1' },
    { id: 'device-2', userId: 'user-2', token: 'token-2' },
  ] as NotificationDevice[];
  const queryBuilder = {
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getMany: jest.fn(),
  };
  const repository = {
    createQueryBuilder: jest.fn(() => queryBuilder),
    delete: jest.fn(),
  };
  const messaging = { sendEach: jest.fn() };
  const provider = { messaging } as unknown as FirebaseMessagingProvider;
  const service = new FirebasePushDeliveryService(
    repository as unknown as Repository<NotificationDevice>,
    provider,
  );
  const notifications = [
    {
      id: 'notification-1',
      user_id: 'user-1',
      type: 'new_offer',
      title: 'New offer',
      body: 'A shop has a new offer',
      offer_id: 'offer-1',
      shop_id: 'shop-1',
    },
    {
      id: 'notification-2',
      user_id: 'user-2',
      type: 'new_shop',
      title: 'New shop',
      body: 'A shop joined',
      offer_id: null,
      shop_id: 'shop-2',
    },
  ];

  beforeEach(() => {
    jest.resetAllMocks();
    queryBuilder.innerJoin.mockReturnThis();
    queryBuilder.where.mockReturnThis();
    queryBuilder.andWhere.mockReturnThis();
    queryBuilder.getMany.mockResolvedValue(devices);
    repository.createQueryBuilder.mockReturnValue(queryBuilder);
  });

  it('sends one personalized message per eligible device', async () => {
    messaging.sendEach.mockResolvedValue({
      responses: [{ success: true }, { success: true }],
      failureCount: 0,
    });
    await service.deliverCreatedNotifications(notifications);
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.is_active = true');
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'user.notifications_enabled = true',
    );
    const sent = messaging.sendEach.mock.calls[0][0];
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({
      token: 'token-1',
      notification: { title: 'New offer', body: 'A shop has a new offer' },
      data: { notificationId: 'notification-1', offerId: 'offer-1' },
    });
    expect(sent[1].data.shopId).toBe('shop-2');
  });

  it('removes invalid and expired tokens without logging their values', async () => {
    messaging.sendEach.mockResolvedValue({
      responses: [
        {
          success: false,
          error: { code: 'messaging/registration-token-not-registered' },
        },
        {
          success: false,
          error: { code: 'messaging/invalid-registration-token' },
        },
      ],
      failureCount: 2,
    });
    await service.deliverCreatedNotifications(notifications);
    expect(repository.delete).toHaveBeenCalledWith({
      id: In(['device-1', 'device-2']),
    });
  });

  it('does nothing if Firebase is unavailable', async () => {
    const unavailable = new FirebasePushDeliveryService(
      repository as unknown as Repository<NotificationDevice>,
      { messaging: null } as unknown as FirebaseMessagingProvider,
    );
    await unavailable.deliverCreatedNotifications(notifications);
    expect(repository.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('does not throw when Firebase send fails', async () => {
    messaging.sendEach.mockRejectedValue(new Error('unavailable'));
    await expect(
      service.deliverCreatedNotifications(notifications),
    ).resolves.toBeUndefined();
    expect(repository.delete).not.toHaveBeenCalled();
  });
});
