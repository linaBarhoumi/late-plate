import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNotificationIdempotency1796301000000
  implements MigrationInterface
{
  name = 'AddNotificationIdempotency1796301000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Conserver la notification la plus récente avant d'ajouter les contraintes.
    await queryRunner.query(`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY user_id, offer_id
                 ORDER BY created_at DESC, id DESC
               ) AS position
        FROM notifications
        WHERE offer_id IS NOT NULL
      )
      DELETE FROM notifications notification
      USING ranked
      WHERE notification.id = ranked.id AND ranked.position > 1
    `);
    await queryRunner.query(`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY user_id, shop_id
                 ORDER BY created_at DESC, id DESC
               ) AS position
        FROM notifications
        WHERE shop_id IS NOT NULL AND type = 'new_shop'
      )
      DELETE FROM notifications notification
      USING ranked
      WHERE notification.id = ranked.id AND ranked.position > 1
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_notifications_user_offer" ON "notifications" ("user_id", "offer_id") WHERE "offer_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_notifications_user_new_shop" ON "notifications" ("user_id", "shop_id") WHERE "shop_id" IS NOT NULL AND "type" = 'new_shop'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "UQ_notifications_user_new_shop"`,
    );
    await queryRunner.query(`DROP INDEX "UQ_notifications_user_offer"`);
  }
}
