import { randomBytes } from 'node:crypto';
import { MigrationInterface, QueryRunner } from 'typeorm';

export class UpgradePickupCodeForQr1796240000000
  implements MigrationInterface
{
  name = 'UpgradePickupCodeForQr1796240000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reservations" ALTER COLUMN "pickup_code" TYPE character varying(64)`,
    );
    await queryRunner.query(
            `ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "picked_up_at" TIMESTAMP WITH TIME ZONE`,
    );

    // Remplacer les anciens codes courts. Les livraisons n'ont pas de QR de retrait.
    const reservations: { id: string; fulfillment_type: string }[] =
      await queryRunner.query(
        `SELECT "id", "fulfillment_type" FROM "reservations"`,
      );
    for (const reservation of reservations) {
      const token =
        reservation.fulfillment_type === 'pickup'
          ? randomBytes(32).toString('base64url')
          : null;
      await queryRunner.query(
        `UPDATE "reservations" SET "pickup_code" = $1 WHERE "id" = $2`,
        [token, reservation.id],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Keep the wider column to avoid truncating 256-bit tokens on rollback.
    await queryRunner.query(
      `ALTER TABLE "reservations" DROP COLUMN "picked_up_at"`,
    );
  }
}
