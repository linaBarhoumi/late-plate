import { randomInt } from 'node:crypto';
import { MigrationInterface, QueryRunner } from 'typeorm';

// Même alphabet que src/reservations/pickup-code.ts (une migration reste
// autonome : elle ne dépend pas du code applicatif qui peut évoluer)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomCode(): string {
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}

export class AddPickupCodeToReservations1796151000000
  implements MigrationInterface
{
  name = 'AddPickupCodeToReservations1796151000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reservations" ADD "pickup_code" character varying(8)`,
    );

    // Donner un code aux réservations déjà existantes
    const rows: { id: string }[] = await queryRunner.query(
      `SELECT "id" FROM "reservations"`,
    );
    const used = new Set<string>();
    for (const row of rows) {
      let code = randomCode();
      while (used.has(code)) {
        code = randomCode();
      }
      used.add(code);
      await queryRunner.query(
        `UPDATE "reservations" SET "pickup_code" = $1 WHERE "id" = $2`,
        [code, row.id],
      );
    }

    await queryRunner.query(
      `ALTER TABLE "reservations" ADD CONSTRAINT "UQ_reservations_pickup_code" UNIQUE ("pickup_code")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reservations" DROP CONSTRAINT "UQ_reservations_pickup_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" DROP COLUMN "pickup_code"`,
    );
  }
}