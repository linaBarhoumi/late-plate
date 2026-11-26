import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type EnvironmentReader = (name: string) => string | undefined;

export interface SharedDatabaseConnectionOptions {
  type: 'postgres';
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  ssl: false | { rejectUnauthorized: boolean; ca?: Buffer };
  installExtensions: false;
  extra: { options: string };
}

const REQUIRED_DATABASE_VARIABLES = [
  'DB_HOST',
  'DB_PORT',
  'DB_USER',
  'DB_PASSWORD',
  'DB_NAME',
] as const;

export function createDatabaseConnectionOptions(
  readEnvironment: EnvironmentReader = (name) => process.env[name],
): SharedDatabaseConnectionOptions {
  const values = new Map<string, string>();
  for (const name of REQUIRED_DATABASE_VARIABLES) {
    const value = readEnvironment(name);
    if (value === undefined || value.trim() === '') {
      throw new Error(
        `Required database environment variable ${name} is missing.`,
      );
    }
    values.set(name, value);
  }

  const portText = values.get('DB_PORT')!;
  if (!/^\d+$/.test(portText.trim())) {
    throw new Error('DB_PORT must be an integer between 1 and 65535.');
  }
  const port = Number(portText);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DB_PORT must be an integer between 1 and 65535.');
  }

  const environment = (readEnvironment('NODE_ENV') ?? '').trim().toLowerCase();
  const isLocalEnvironment =
    environment === 'development' || environment === 'test';
  const configuredMode = readEnvironment('DB_SSL_MODE')?.trim().toLowerCase();
  const sslMode =
    configuredMode || (isLocalEnvironment ? 'disable' : 'verify-full');
  const caFile = readEnvironment('DB_SSL_CA_FILE');
  if (
    caFile !== undefined &&
    caFile.trim() !== '' &&
    sslMode !== 'verify-full'
  ) {
    throw new Error(
      'DB_SSL_CA_FILE can only be used with DB_SSL_MODE=verify-full.',
    );
  }

  let ssl: SharedDatabaseConnectionOptions['ssl'];
  if (sslMode === 'disable') {
    if (!isLocalEnvironment) {
      throw new Error(
        'DB_SSL_MODE=disable is only allowed when NODE_ENV is development or test.',
      );
    }
    ssl = false;
  } else if (sslMode === 'require') {
    if (!isLocalEnvironment) {
      throw new Error(
        'DB_SSL_MODE=require does not verify the server certificate and is only allowed when NODE_ENV is development or test.',
      );
    }
    ssl = { rejectUnauthorized: false };
  } else if (sslMode === 'verify-full') {
    let ca: Buffer | undefined;
    if (caFile !== undefined && caFile.trim() !== '') {
      try {
        ca = readFileSync(resolve(caFile));
      } catch {
        throw new Error('DB_SSL_CA_FILE could not be read.');
      }
    }
    ssl = ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
  } else {
    throw new Error(
      'DB_SSL_MODE must be one of: disable, require, verify-full.',
    );
  }

  return {
    type: 'postgres',
    host: values.get('DB_HOST')!,
    port,
    username: values.get('DB_USER')!,
    password: values.get('DB_PASSWORD')!,
    database: values.get('DB_NAME')!,
    ssl,
    // Let the ordered prerequisite migration choose the extension schema.
    // TypeORM's default auto-installer issues CREATE EXTENSION without SCHEMA.
    installExtensions: false,
    // Supabase recommends installing PostGIS in `extensions`; include it in
    // the connection search path while retaining PostgreSQL's default `public`.
    extra: { options: '-c search_path=public,extensions' },
  };
}
