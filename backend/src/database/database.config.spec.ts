import { DataSource } from 'typeorm';
import { createDatabaseConnectionOptions } from './database.config';

jest.mock('dotenv', () => ({ config: jest.fn() }));

describe('createDatabaseConnectionOptions', () => {
  const baseEnvironment: Record<string, string> = {
    DB_HOST: 'pooler.example.invalid',
    DB_PORT: '5432',
    DB_USER: 'unit-test-user',
    DB_PASSWORD: 'unit-test-password',
    DB_NAME: 'unit-test-database',
    NODE_ENV: 'development',
  };

  const readFrom = (overrides: Record<string, string> = {}) => {
    const environment = { ...baseEnvironment, ...overrides };
    return (name: string) => environment[name];
  };

  it('uses the shared connection values and keeps local development SSL configurable', () => {
    expect(createDatabaseConnectionOptions(readFrom())).toEqual({
      type: 'postgres',
      host: baseEnvironment.DB_HOST,
      port: 5432,
      username: baseEnvironment.DB_USER,
      password: baseEnvironment.DB_PASSWORD,
      database: baseEnvironment.DB_NAME,
      ssl: false,
      installExtensions: false,
      extra: { options: '-c search_path=public,extensions' },
    });
  });

  it('supports explicit encrypted but unverified TLS outside production', () => {
    const options = createDatabaseConnectionOptions(
      readFrom({ DB_SSL_MODE: 'require' }),
    );
    expect(options.ssl).toEqual({ rejectUnauthorized: false });
  });

  it('defaults production connections to certificate verification', () => {
    const options = createDatabaseConnectionOptions(
      readFrom({ NODE_ENV: 'production' }),
    );
    expect(options.ssl).toEqual({ rejectUnauthorized: true });
  });

  it('defaults to verification when NODE_ENV is not set', () => {
    const options = createDatabaseConnectionOptions((name) =>
      name === 'NODE_ENV' ? undefined : baseEnvironment[name],
    );
    expect(options.ssl).toEqual({ rejectUnauthorized: true });
  });

  it.each(['disable', 'require'])(
    'rejects DB_SSL_MODE=%s in production',
    (mode) => {
      expect(() =>
        createDatabaseConnectionOptions(
          readFrom({ NODE_ENV: 'production', DB_SSL_MODE: mode }),
        ),
      ).toThrow(/only allowed when NODE_ENV is development or test/);
    },
  );

  it.each(['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'])(
    'fails clearly when %s is missing',
    (name) => {
      expect(() =>
        createDatabaseConnectionOptions((key) =>
          key === name ? undefined : baseEnvironment[key],
        ),
      ).toThrow(`Required database environment variable ${name} is missing.`);
    },
  );

  it('rejects malformed ports and unsupported SSL modes', () => {
    expect(() =>
      createDatabaseConnectionOptions(readFrom({ DB_PORT: '5432x' })),
    ).toThrow(/DB_PORT must be an integer/);
    expect(() =>
      createDatabaseConnectionOptions(readFrom({ DB_SSL_MODE: 'prefer' })),
    ).toThrow(/DB_SSL_MODE must be one of/);
  });

  it('loads the TypeORM CLI data source options without opening a connection or reading .env', () => {
    const names = [
      'DB_HOST',
      'DB_PORT',
      'DB_USER',
      'DB_PASSWORD',
      'DB_NAME',
      'NODE_ENV',
      'DB_SSL_MODE',
    ];
    const previous = new Map(names.map((name) => [name, process.env[name]]));
    Object.assign(process.env, {
      ...baseEnvironment,
      NODE_ENV: 'production',
      DB_SSL_MODE: 'verify-full',
    });

    try {
      let dataSource: DataSource | undefined;
      jest.isolateModules(() => {
        dataSource = require('../data-source').default as DataSource;
      });

      expect(dataSource).toBeDefined();
      expect(dataSource!.options.type).toBe('postgres');
      expect(dataSource!.options.host).toBe(baseEnvironment.DB_HOST);
      expect(dataSource!.options.port).toBe(5432);
      expect(dataSource!.options.ssl).toEqual({ rejectUnauthorized: true });
      expect(dataSource!.options.extra).toEqual({
        options: '-c search_path=public,extensions',
      });
      expect(dataSource!.options.installExtensions).toBe(false);
      expect(dataSource!.isInitialized).toBe(false);
    } finally {
      for (const [name, value] of previous) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }
  });
});
