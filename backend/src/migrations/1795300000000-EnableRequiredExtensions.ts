import { MigrationInterface, QueryRunner } from 'typeorm';

/** Install schema prerequisites before any application tables are created. */
export class EnableRequiredExtensions1795300000000
  implements MigrationInterface
{
  name = 'EnableRequiredExtensions1795300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE SCHEMA IF NOT EXISTS extensions');
    await queryRunner.query(
      'CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions',
    );
    await queryRunner.query(
      'CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions',
    );
  }

  // Extensions may be shared by other database objects or applications.
  // Deliberately leave them installed when rolling back application migrations.
  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
