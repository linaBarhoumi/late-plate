import { MigrationExecutor, type DataSource } from 'typeorm';

export const RESCUE_POINT_MIGRATION_NAME =
  'CreateRescuePointTransactions1796500001000';

const MIGRATION_LOCK_KEY = '1796500001000';

export class TargetedMigrationPreconditionError extends Error {}

export async function runRescuePointMigration(
  dataSource: DataSource,
): Promise<'applied' | 'already-applied'> {
  if (dataSource.options.type !== 'postgres') {
    throw new TargetedMigrationPreconditionError(
      'The targeted migration runner requires PostgreSQL.',
    );
  }
  if (
    dataSource.options.synchronize === true ||
    dataSource.options.migrationsRun === true ||
    dataSource.options.dropSchema === true
  ) {
    throw new TargetedMigrationPreconditionError(
      'Automatic schema changes are disabled for the targeted migration runner.',
    );
  }

  const initializedHere = !dataSource.isInitialized;
  if (initializedHere) await dataSource.initialize();

  const queryRunner = dataSource.createQueryRunner();
  let transactionStarted = false;
  try {
    await queryRunner.connect();
    await queryRunner.startTransaction();
    transactionStarted = true;
    await queryRunner.query('SELECT pg_advisory_xact_lock($1::bigint)', [
      MIGRATION_LOCK_KEY,
    ]);

    if (!(await queryRunner.hasTable('public.migrations'))) {
      throw new TargetedMigrationPreconditionError(
        'The TypeORM migration history table is missing; stopping without creating it.',
      );
    }

    const ledgerTableExists = await queryRunner.hasTable(
      'public.rescue_point_transactions',
    );
    const prerequisitesExist =
      (await queryRunner.hasTable('public.users')) &&
      (await queryRunner.hasTable('public.reservations'));
    if (!prerequisitesExist) {
      throw new TargetedMigrationPreconditionError(
        'Required public.users or public.reservations table is missing.',
      );
    }

    const uuidFunctionRows: Array<{ available: boolean }> =
      await queryRunner.query(
        `SELECT to_regprocedure('extensions.uuid_generate_v4()') IS NOT NULL AS available`,
      );
    if (uuidFunctionRows[0]?.available !== true) {
      throw new TargetedMigrationPreconditionError(
        'The extensions.uuid_generate_v4() prerequisite is missing.',
      );
    }

    const executor = new MigrationExecutor(dataSource, queryRunner);
    const executed = await executor.getExecutedMigrations();
    const migrationIsRecorded = executed.some(
      (migration) => migration.name === RESCUE_POINT_MIGRATION_NAME,
    );

    if (migrationIsRecorded && ledgerTableExists) {
      await queryRunner.commitTransaction();
      transactionStarted = false;
      return 'already-applied';
    }
    if (migrationIsRecorded || ledgerTableExists) {
      throw new TargetedMigrationPreconditionError(
        'Migration history and rescue_point_transactions table disagree; stopping for manual review.',
      );
    }

    const target = (await executor.getPendingMigrations()).find(
      (migration) => migration.name === RESCUE_POINT_MIGRATION_NAME,
    );
    if (!target?.instance) {
      throw new TargetedMigrationPreconditionError(
        'The target migration is not available as a pending migration.',
      );
    }

    await target.instance.up(queryRunner);
    await executor.insertMigration(target);
    await queryRunner.commitTransaction();
    transactionStarted = false;
    return 'applied';
  } catch (error) {
    if (transactionStarted) {
      try {
        await queryRunner.rollbackTransaction();
      } catch (rollbackError) {
        throw new AggregateError(
          [error, rollbackError],
          'Targeted migration failed and its transaction could not be rolled back.',
        );
      }
    }
    throw error;
  } finally {
    await queryRunner.release();
    if (initializedHere) await dataSource.destroy();
  }
}
