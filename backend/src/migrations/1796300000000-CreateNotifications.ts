import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateNotifications1796300000000 implements MigrationInterface {
  name = 'CreateNotifications1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Préférence : chaque utilisateur peut couper les notifications
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "notifications_enabled" boolean NOT NULL DEFAULT true`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "notifications" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "type" character varying(30) NOT NULL,
        "title" character varying(150) NOT NULL,
        "body" text NOT NULL,
        "offer_id" uuid,
        "shop_id" uuid,
        "read_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notifications_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_notifications_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_notifications_offer" FOREIGN KEY ("offer_id")
          REFERENCES "offers"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_notifications_shop" FOREIGN KEY ("shop_id")
          REFERENCES "shops"("id") ON DELETE CASCADE
      )
    `);

    // Liste d'un utilisateur, de la plus récente à la plus ancienne
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_notifications_user_created" ON "notifications" ("user_id", "created_at" DESC)`,
    );
    // Compteur de non lues
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_notifications_user_unread" ON "notifications" ("user_id") WHERE "read_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "notifications"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "notifications_enabled"`,
    );
  }
}