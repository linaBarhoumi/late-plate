import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { NotificationDevice } from './notification-device.entity';
import { FirebaseMessagingProvider } from './firebase-messaging.provider';

export interface CreatedNotificationForPush {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  offer_id: string | null;
  shop_id: string | null;
}

@Injectable()
export class FirebasePushDeliveryService {
  private readonly logger = new Logger(FirebasePushDeliveryService.name);

  constructor(
    @InjectRepository(NotificationDevice)
    private readonly devicesRepository: Repository<NotificationDevice>,
    private readonly firebase: FirebaseMessagingProvider,
  ) {}

  async deliverCreatedNotifications(
    notifications: CreatedNotificationForPush[],
  ): Promise<void> {
    const messaging = this.firebase.messaging;
    if (!messaging || notifications.length === 0) return;

    const userIds = [
      ...new Set(notifications.map((notification) => notification.user_id)),
    ];
    try {
      const devices = await this.devicesRepository
        .createQueryBuilder('device')
        .innerJoin('device.user', 'user')
        .where('device.user_id IN (:...userIds)', { userIds })
        .andWhere('user.is_active = true')
        .andWhere('user.notifications_enabled = true')
        .getMany();

      const notificationByUser = new Map(
        notifications.map((notification) => [
          notification.user_id,
          notification,
        ]),
      );
      const messages = devices.flatMap((device) => {
        const notification = notificationByUser.get(device.userId);
        if (!notification) return [];
        return [
          {
            token: device.token,
            notification: {
              title: notification.title,
              body: notification.body,
            },
            data: {
              notificationId: notification.id,
              type: notification.type,
              ...(notification.offer_id
                ? { offerId: notification.offer_id }
                : {}),
              ...(notification.shop_id ? { shopId: notification.shop_id } : {}),
            },
          },
        ];
      });

      for (let offset = 0; offset < messages.length; offset += 500) {
        const batch = messages.slice(offset, offset + 500);
        try {
          const result = await messaging.sendEach(batch);
          const invalidDeviceIds = result.responses.flatMap(
            (response, index) => {
              const code = response.error?.code;
              if (
                !response.success &&
                (code === 'messaging/registration-token-not-registered' ||
                  code === 'messaging/invalid-registration-token')
              ) {
                return [
                  devices.find((device) => device.token === batch[index].token)
                    ?.id,
                ].filter((id): id is string => Boolean(id));
              }
              return [];
            },
          );
          if (invalidDeviceIds.length) {
            await this.devicesRepository.delete({ id: In(invalidDeviceIds) });
          }
          const failures = result.failureCount;
          if (failures) {
            this.logger.warn(`FCM delivery failed for ${failures} device(s).`);
          }
        } catch {
          this.logger.warn(
            'FCM batch delivery failed; in-app notifications are preserved.',
          );
        }
      }
    } catch {
      this.logger.warn('FCM delivery could not load registered devices.');
    }
  }
}
