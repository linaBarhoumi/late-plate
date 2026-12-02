import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIsActiveToUsers1796190000000 implements MigrationInterface {
  name = 'AddIsActiveToUsers1796190000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // DEFAULT true : tous les comptes existants restent actifs
    await queryRunner.query(
      `ALTER TABLE "users" ADD "is_active" boolean NOT NULL DEFAULT true`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "is_active"`);
  }
}
