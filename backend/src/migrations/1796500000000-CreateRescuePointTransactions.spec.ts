import { QueryRunner } from 'typeorm';
import { CreateRescuePointTransactions1796500000000 } from './1796500000000-CreateRescuePointTransactions';

describe('CreateRescuePointTransactions1796500000000 migration', () => {
  it('creates the ledger with owner/reservation FKs and a unique award per reservation', async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    const migration = new CreateRescuePointTransactions1796500000000();

    await migration.up({ query } as unknown as QueryRunner);

    const sql = query.mock.calls[0][0] as string;
    expect(sql).toContain('CREATE TABLE "rescue_point_transactions"');
    expect(sql).toContain('"points_delta" integer NOT NULL');
    expect(sql).toContain('"award_type" character varying(48) NOT NULL');
    expect(sql).toContain('REFERENCES "users"("id") ON DELETE RESTRICT');
    expect(sql).toContain('REFERENCES "reservations"("id") ON DELETE RESTRICT');
    expect(sql).toContain('UNIQUE ("reservation_id", "award_type")');
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1][0]).toContain(
      'CREATE INDEX "IDX_rescue_point_transactions_user_created"',
    );
  });
});
