import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { OfferStatus } from '../offers/offer-status.enum';
import { UserRole } from '../users/user-role.enum';
import { NotificationType } from './notification-type.enum';
import {
  CreatedNotificationForPush,
  FirebasePushDeliveryService,
} from './firebase-push-delivery.service';

const NEW_OFFER_SQL = `
  WITH new_offer AS (
    SELECT o.id AS offer_id, o.title, o.diet,
           s.id AS shop_id, s.name AS shop_name,
           s.category AS shop_category, s.owner_id
    FROM offers o
    JOIN shops s ON s.id = o.shop_id
    JOIN users owner ON owner.id = s.owner_id
    WHERE o.id = $1 AND o.status = $2 AND owner.is_active = true
  ),
  matched_favorites AS (
    SELECT DISTINCT f.user_id
    FROM favorites f
    JOIN offers fo ON fo.id = f.offer_id
    JOIN shops fs ON fs.id = fo.shop_id
    CROSS JOIN new_offer n
    WHERE fs.id = n.shop_id
       OR (n.shop_category IS NOT NULL AND LOWER(fs.category) = LOWER(n.shop_category))
       OR (n.diet IS NOT NULL AND LOWER(fo.diet) = LOWER(n.diet))
  ),
  inserted AS (
    INSERT INTO notifications (user_id, type, title, body, offer_id, shop_id)
    SELECT u.id,
           CASE WHEN sim.user_id IS NULL THEN $5::varchar ELSE $4::varchar END,
           CASE WHEN sim.user_id IS NULL
                THEN 'Nouvelle offre anti-gaspi'
                ELSE 'Pour vous' END,
           n.title || ' chez ' || n.shop_name,
           n.offer_id,
           n.shop_id
    FROM users u
    CROSS JOIN new_offer n
    LEFT JOIN matched_favorites sim ON sim.user_id = u.id
    WHERE u.role = $3
      AND u.is_active = true
      AND u.notifications_enabled = true
      AND u.id <> n.owner_id
      AND NOT EXISTS (
        SELECT 1 FROM notifications x
        WHERE x.user_id = u.id AND x.offer_id = n.offer_id
      )
    ON CONFLICT DO NOTHING
    RETURNING id, user_id, type, title, body, offer_id, shop_id
  )
  SELECT id, user_id, type, title, body, offer_id, shop_id FROM inserted
`;

const NEW_SHOP_SQL = `
  WITH new_shop AS (
    SELECT s.id AS shop_id, s.name, s.owner_id
    FROM shops s
    JOIN users owner ON owner.id = s.owner_id
    WHERE s.id = $1 AND owner.is_active = true
  ),
  inserted AS (
    INSERT INTO notifications (user_id, type, title, body, shop_id)
    SELECT u.id,
           $3::varchar,
           'Nouveau commerce sur Late Plate',
           n.name || ' vient d''ouvrir. Découvrez ses offres anti-gaspi.',
           n.shop_id
    FROM users u
    CROSS JOIN new_shop n
    WHERE u.role = $2
      AND u.is_active = true
      AND u.notifications_enabled = true
      AND u.id <> n.owner_id
      AND NOT EXISTS (
        SELECT 1 FROM notifications x
        WHERE x.user_id = u.id AND x.shop_id = n.shop_id AND x.type = $3
      )
    ON CONFLICT DO NOTHING
    RETURNING id, user_id, type, title, body, offer_id, shop_id
  )
  SELECT id, user_id, type, title, body, offer_id, shop_id FROM inserted
`;

@Injectable()
export class NotificationsDispatcher {
  private readonly logger = new Logger(NotificationsDispatcher.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly pushDelivery: FirebasePushDeliveryService,
  ) {}

  // Retourne le nombre de notifications créées
  async notifyNewOffer(offerId: string): Promise<number> {
    const rows: CreatedNotificationForPush[] = await this.dataSource.query(
      NEW_OFFER_SQL,
      [
        offerId,
        OfferStatus.ACTIVE,
        UserRole.CLIENT,
        NotificationType.SIMILAR_OFFER,
        NotificationType.NEW_OFFER,
      ],
    );
    await this.deliverPushBestEffort(rows);
    return rows.length;
  }

  async notifyNewShop(shopId: string): Promise<number> {
    const rows: CreatedNotificationForPush[] = await this.dataSource.query(
      NEW_SHOP_SQL,
      [shopId, UserRole.CLIENT, NotificationType.NEW_SHOP],
    );
    await this.deliverPushBestEffort(rows);
    return rows.length;
  }

  async notifyPointsEarned(userId: string, points: number): Promise<number> {
    const rows: CreatedNotificationForPush[] = await this.dataSource.query(
      `INSERT INTO notifications (user_id, type, title, body)
       SELECT u.id, $3, 'Points gagnés', $4
       FROM users u WHERE u.id = $1 AND u.role = $2 AND u.is_active = true AND u.notifications_enabled = true
       RETURNING id, user_id, type, title, body, offer_id, shop_id`,
      [userId, UserRole.CLIENT, NotificationType.POINTS_EARNED, `Vous avez gagné ${points} points.`],
    );
    await this.deliverPushBestEffort(rows);
    return rows.length;
  }

  private async deliverPushBestEffort(
    notifications: CreatedNotificationForPush[],
  ): Promise<void> {
    try {
      await this.pushDelivery.deliverCreatedNotifications(notifications);
    } catch {
      this.logger.warn(
        'FCM delivery failed; in-app notifications are preserved.',
      );
    }
  }
}
