import { config } from 'dotenv';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { createDatabaseConnectionOptions } from './database/database.config';
import { migrationImplementationGlob } from './database/migration-discovery';

config({ path: join(__dirname, '..', '..', '.env') });

export default new DataSource({
  ...createDatabaseConnectionOptions(),
  entities: [join(__dirname, '**', '*.entity.{ts,js}')],
  migrations: [join(__dirname, 'migrations', migrationImplementationGlob())],
});
