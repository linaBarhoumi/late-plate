import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/user.entity';
import { NotificationsController } from './notifications.controller';
import { NotificationsDispatcher } from './notifications-dispatcher.service';
import { NotificationsListener } from './notifications.listener';
import { Notification } from './notification.entity';
import { NotificationsService } from './notifications.service';
import { NotificationDevice } from './notification-device.entity';
import { NotificationDevicesService } from './notification-devices.service';
import { FirebaseMessagingProvider } from './firebase-messaging.provider';
import { FirebasePushDeliveryService } from './firebase-push-delivery.service';

@Module({
  imports: [TypeOrmModule.forFeature([Notification, NotificationDevice, User])],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationDevicesService,
    FirebaseMessagingProvider,
    FirebasePushDeliveryService,
    NotificationsDispatcher,
    NotificationsListener,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
