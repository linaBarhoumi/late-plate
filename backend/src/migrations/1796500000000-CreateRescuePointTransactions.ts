import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRescuePointTransactions1796500000000
  implements MigrationInterface
{
  name = 'CreateRescuePointTransactions1796500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "rescue_point_transactions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "reservation_id" uuid NOT NULL,
        "points_delta" integer NOT NULL,
        "award_type" character varying(48) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_rescue_point_transactions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_rescue_point_transactions_user"
          FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_rescue_point_transactions_reservation"
          FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT,
        CONSTRAINT "UQ_rescue_point_transactions_reservation_award"
          UNIQUE ("reservation_id", "award_type")
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_rescue_point_transactions_user_created" ON "rescue_point_transactions" ("user_id", "created_at")',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP INDEX "IDX_rescue_point_transactions_user_created"',
    );
    await queryRunner.query('DROP TABLE "rescue_point_transactions"');
  }
}
