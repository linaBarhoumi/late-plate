import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateNotificationDevices1796302000000 implements MigrationInterface {
  name = 'CreateNotificationDevices1796302000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "notification_devices" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "device_id" character varying(255) NOT NULL,
        "platform" character varying(20) NOT NULL,
        "token" text NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notification_devices_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_notification_devices_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "CK_notification_devices_platform"
          CHECK ("platform" IN ('android', 'ios', 'web'))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_notification_devices_device" ON "notification_devices" ("device_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_notification_devices_token" ON "notification_devices" ("token")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "notification_devices"`);
  }
}
