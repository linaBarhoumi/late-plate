import { Migration, MigrationExecutor, type DataSource } from 'typeorm';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import {
  RESCUE_POINT_MIGRATION_NAME,
  runRescuePointMigration,
} from './run-rescue-point-migration';

describe('runRescuePointMigration', () => {
  afterEach(() => jest.restoreAllMocks());

  function setup(
    options: {
      tables?: string[];
      executed?: Migration[];
      pending?: Migration[];
      uuidFunctionAvailable?: boolean;
      synchronize?: boolean;
      migrationsRun?: boolean;
    } = {},
  ) {
    const tables = new Set(
      options.tables ?? [
        'public.migrations',
        'public.users',
        'public.reservations',
      ],
    );
    const rollbackTransaction = jest.fn(async () => undefined);
    const queryRunner = {
      connect: jest.fn(async () => undefined),
      startTransaction: jest.fn(async () => undefined),
      query: jest.fn(async (sql: string) =>
        sql.includes('uuid_generate_v4')
          ? [{ available: options.uuidFunctionAvailable ?? true }]
          : [],
      ),
      hasTable: jest.fn(async (name: string) => tables.has(name)),
      commitTransaction: jest.fn(async () => undefined),
      rollbackTransaction,
      release: jest.fn(async () => undefined),
    };
    const initialize = jest.fn(async () => {
      dataSource.isInitialized = true;
      return dataSource;
    });
    const dataSource = {
      options: {
        type: 'postgres',
        synchronize: options.synchronize ?? false,
        migrationsRun: options.migrationsRun ?? false,
        dropSchema: false,
      },
      isInitialized: false,
      initialize,
      destroy: jest.fn(async () => undefined),
      createQueryRunner: jest.fn(() => queryRunner),
      driver: {
        options: { schema: undefined },
        database: 'test',
        buildTableName: jest.fn((name: string) => name),
      },
    } as unknown as DataSource;
    const migrationUp = jest.fn(async () => undefined);
    const target = new Migration(
      undefined,
      1796500001000,
      RESCUE_POINT_MIGRATION_NAME,
      {
        up: migrationUp,
        down: jest.fn(async () => undefined),
      },
    );

    jest
      .spyOn(MigrationExecutor.prototype, 'getExecutedMigrations')
      .mockResolvedValue(options.executed ?? []);
    const getPendingMigrations = jest
      .spyOn(MigrationExecutor.prototype, 'getPendingMigrations')
      .mockResolvedValue(options.pending ?? [target]);
    const recordMigration = jest
      .spyOn(MigrationExecutor.prototype, 'insertMigration')
      .mockResolvedValue();
    const runAllPending = jest
      .spyOn(MigrationExecutor.prototype, 'executePendingMigrations')
      .mockResolvedValue([]);

    return {
      dataSource,
      queryRunner,
      target,
      migrationUp,
      initialize,
      rollbackTransaction,
      recordMigration,
      runAllPending,
      getPendingMigrations,
      tables,
    };
  }

  it('executes and records only the requested migration', async () => {
    const unrelatedUp = jest.fn(async () => undefined);
    const unrelated = new Migration(
      undefined,
      1796500000000,
      'CreateAdminAuditLogs1796500000000',
      {
        up: unrelatedUp,
        down: jest.fn(async () => undefined),
      },
    );
    const {
      dataSource,
      queryRunner,
      target,
      migrationUp,
      recordMigration,
      runAllPending,
      getPendingMigrations,
    } = setup();
    getPendingMigrations.mockResolvedValue([unrelated, target]);

    await expect(runRescuePointMigration(dataSource)).resolves.toBe('applied');

    expect(migrationUp).toHaveBeenCalledWith(queryRunner);
    expect(unrelatedUp).not.toHaveBeenCalled();
    expect(recordMigration).toHaveBeenCalledWith(target);
    expect(runAllPending).not.toHaveBeenCalled();
    expect(queryRunner.commitTransaction).toHaveBeenCalledTimes(1);
    expect(queryRunner.rollbackTransaction).not.toHaveBeenCalled();
  });

  it('refuses automatic migration or synchronization configuration', async () => {
    const synchronized = setup({ synchronize: true });

    await expect(
      runRescuePointMigration(synchronized.dataSource),
    ).rejects.toThrow(/Automatic schema changes are disabled/);
    expect(synchronized.initialize).not.toHaveBeenCalled();
    expect(synchronized.migrationUp).not.toHaveBeenCalled();

    const automaticMigrations = setup({ migrationsRun: true });
    await expect(
      runRescuePointMigration(automaticMigrations.dataSource),
    ).rejects.toThrow(/Automatic schema changes are disabled/);
    expect(automaticMigrations.initialize).not.toHaveBeenCalled();
  });

  it('does not execute or record again when both the table and migration exist', async () => {
    const { dataSource, migrationUp, recordMigration, runAllPending } = setup({
      tables: [
        'public.migrations',
        'public.users',
        'public.reservations',
        'public.rescue_point_transactions',
      ],
      executed: [
        new Migration(undefined, 1796500001000, RESCUE_POINT_MIGRATION_NAME),
      ],
    });

    await expect(runRescuePointMigration(dataSource)).resolves.toBe(
      'already-applied',
    );

    expect(migrationUp).not.toHaveBeenCalled();
    expect(recordMigration).not.toHaveBeenCalled();
    expect(runAllPending).not.toHaveBeenCalled();
  });

  it.each([
    {
      tables: ['public.users', 'public.reservations'],
      executed: [],
    },
    {
      tables: [
        'public.migrations',
        'public.users',
        'public.reservations',
        'public.rescue_point_transactions',
      ],
      executed: [],
    },
    {
      tables: ['public.migrations', 'public.users', 'public.reservations'],
      executed: [
        new Migration(undefined, 1796500001000, RESCUE_POINT_MIGRATION_NAME),
      ],
    },
  ])(
    'stops on missing migration history or inconsistent table/history state',
    async (state) => {
      const { dataSource, migrationUp, recordMigration, rollbackTransaction } =
        setup(state);

      await expect(runRescuePointMigration(dataSource)).rejects.toThrow();

      expect(migrationUp).not.toHaveBeenCalled();
      expect(recordMigration).not.toHaveBeenCalled();
      expect(rollbackTransaction).toHaveBeenCalledTimes(1);
    },
  );

  it('stops if a prerequisite table or UUID function is absent', async () => {
    const missingUuid = setup({ uuidFunctionAvailable: false });

    await expect(
      runRescuePointMigration(missingUuid.dataSource),
    ).rejects.toThrow(/uuid_generate_v4/);
    expect(missingUuid.migrationUp).not.toHaveBeenCalled();

    const missingUsers = setup({
      tables: ['public.migrations', 'public.reservations'],
    });
    await expect(
      runRescuePointMigration(missingUsers.dataSource),
    ).rejects.toThrow(/public.users/);
    expect(missingUsers.migrationUp).not.toHaveBeenCalled();
  });
});
