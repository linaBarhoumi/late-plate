import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsDispatcher } from './notifications-dispatcher.service';
import {
  OFFER_CREATED,
  SHOP_CREATED,
} from './notification-events';
import type {
  OfferCreatedEvent,
  ShopCreatedEvent,
} from './notification-events';
import { LOYALTY_POINTS_EARNED } from '../points/points-events';
import type { PointsEarnedEvent } from '../points/points-events';

@Injectable()
export class NotificationsListener {
  private readonly logger = new Logger(NotificationsListener.name);

  constructor(private readonly dispatcher: NotificationsDispatcher) {}

  @OnEvent(OFFER_CREATED, { async: true })
  async handleOfferCreated(event: OfferCreatedEvent): Promise<void> {
    try {
      const count = await this.dispatcher.notifyNewOffer(event.offerId);
      this.logger.log(`Offre ${event.offerId} : ${count} notification(s)`);
    } catch (error) {
      this.logger.error(
        `Notifications de l'offre ${event.offerId} impossibles`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  @OnEvent(SHOP_CREATED, { async: true })
  async handleShopCreated(event: ShopCreatedEvent): Promise<void> {
    try {
      const count = await this.dispatcher.notifyNewShop(event.shopId);
      this.logger.log(`Commerce ${event.shopId} : ${count} notification(s)`);
    } catch (error) {
      this.logger.error(
        `Notifications du commerce ${event.shopId} impossibles`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  @OnEvent(LOYALTY_POINTS_EARNED, { async: true })
  async handlePointsEarned(event: PointsEarnedEvent): Promise<void> {
    try {
      const count = await this.dispatcher.notifyPointsEarned(event.userId, event.points);
      this.logger.log(`Points notification for ${event.userId}: ${count}`);
    } catch (error) {
      this.logger.error('Points notification failed', error instanceof Error ? error.stack : String(error));
    }
  }
}
