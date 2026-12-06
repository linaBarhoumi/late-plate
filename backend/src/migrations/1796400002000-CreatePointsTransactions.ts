import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePointsTransactions1796400002000
  implements MigrationInterface
{
  name = 'CreatePointsTransactions1796400002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."points_transactions_type_enum" AS ENUM('earn', 'bonus', 'reversal', 'redeem')`,
    );
    await queryRunner.query(`
      CREATE TABLE "public"."points_transactions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "reservation_id" uuid,
        "type" "public"."points_transactions_type_enum" NOT NULL,
        "points" integer NOT NULL,
        "reason" character varying(255) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_points_transactions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_points_transactions_user" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_points_transactions_reservation" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_points_transactions_negative_spend" CHECK ("type" NOT IN ('reversal', 'redeem') OR "points" <= 0)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_points_transactions_user_created" ON "public"."points_transactions" ("user_id", "created_at" DESC)`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_points_transactions_one_earn_per_reservation"
      ON "public"."points_transactions" ("reservation_id")
      WHERE "type" = 'earn' AND "reservation_id" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_points_transactions_one_reversal_per_reservation"
      ON "public"."points_transactions" ("reservation_id")
      WHERE "type" = 'reversal' AND "reservation_id" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_points_transactions_bonus_reason_per_reservation"
      ON "public"."points_transactions" ("reservation_id", "reason")
      WHERE "type" = 'bonus' AND "reservation_id" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_points_transactions_streak_week_per_user"
      ON "public"."points_transactions" ("user_id", "reason")
      WHERE "type" = 'bonus' AND "reason" LIKE 'streak-3-weeks:%'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."UQ_points_transactions_streak_week_per_user"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_points_transactions_bonus_reason_per_reservation"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_points_transactions_one_reversal_per_reservation"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_points_transactions_one_earn_per_reservation"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_points_transactions_user_created"`,
    );
    await queryRunner.query(`DROP TABLE "public"."points_transactions"`);
    await queryRunner.query(
      `DROP TYPE "public"."points_transactions_type_enum"`,
    );
  }
}
