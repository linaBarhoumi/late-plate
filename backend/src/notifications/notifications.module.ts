import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/user.entity';
import { NotificationsController } from './notifications.controller';
import { NotificationsDispatcher } from './notifications-dispatcher.service';
import { NotificationsListener } from './notifications.listener';
import { Notification } from './notification.entity';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [TypeOrmModule.forFeature([Notification, User])],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationsDispatcher,
    NotificationsListener,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}