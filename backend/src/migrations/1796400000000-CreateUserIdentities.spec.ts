import { QueryRunner } from 'typeorm';
import { CreateUserIdentities1796400000000 } from './1796400000000-CreateUserIdentities';

describe('CreateUserIdentities1796400000000 migration', () => {
  let migration: CreateUserIdentities1796400000000;
  let queryRunner: Pick<QueryRunner, 'query'>;

  beforeEach(() => {
    migration = new CreateUserIdentities1796400000000();
    queryRunner = { query: jest.fn().mockResolvedValue(undefined) };
  });

  it('makes password hashes nullable and creates the identity table constraints', async () => {
    await migration.up(queryRunner as QueryRunner);

    const statements = (queryRunner.query as jest.Mock).mock.calls.map(
      ([sql]: [string]) => sql,
    );
    expect(statements).toHaveLength(2);
    expect(statements[0]).toContain(
      'ALTER COLUMN "password_hash" DROP NOT NULL',
    );
    expect(statements[1]).toContain('CREATE TABLE "user_identities"');
    expect(statements[1]).toContain(
      'REFERENCES "users"("id") ON DELETE CASCADE',
    );
    expect(statements[1]).toContain(
      'UNIQUE ("provider", "provider_subject")',
    );
    expect(statements[1]).toContain('"created_at"');
    expect(statements[1]).toContain('"updated_at"');
  });

  it('guards rollback from making passwordless accounts unusable', async () => {
    await migration.down(queryRunner as QueryRunner);

    const statements = (queryRunner.query as jest.Mock).mock.calls.map(
      ([sql]: [string]) => sql,
    );
    expect(statements).toHaveLength(3);
    expect(statements[0]).toContain('"password_hash" IS NULL');
    expect(statements[0]).toContain('RAISE EXCEPTION');
    expect(statements[1]).toBe('DROP TABLE "user_identities"');
    expect(statements[2]).toContain(
      'ALTER COLUMN "password_hash" SET NOT NULL',
    );
  });
});
