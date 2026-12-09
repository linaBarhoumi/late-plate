import dataSource from '../data-source.js';
import {
  RESCUE_POINT_MIGRATION_NAME,
  runRescuePointMigration,
  TargetedMigrationPreconditionError,
} from './run-rescue-point-migration.js';

async function main(): Promise<void> {
  const result = await runRescuePointMigration(dataSource);
  console.info(
    `${RESCUE_POINT_MIGRATION_NAME}: ${result === 'applied' ? 'applied' : 'already applied; no changes made'}.`,
  );
}

void main().catch((error: unknown) => {
  if (error instanceof TargetedMigrationPreconditionError) {
    console.error(error.message);
  } else {
    const databaseCode =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string'
        ? ` (database code ${error.code})`
        : '';
    console.error(
      `Targeted migration failed${databaseCode}; inspect the job status and database migration state. No credentials or row values were logged.`,
    );
  }
  process.exitCode = 1;
});
