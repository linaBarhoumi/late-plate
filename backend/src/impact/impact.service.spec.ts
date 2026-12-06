import { DataSource } from 'typeorm';
import { ImpactService } from './impact.service';

describe('ImpactService', () => {
  it('derives impact from completed rows and scopes all reads to the signed-in user', async () => {
    const dataSource = { query: jest.fn()
      .mockResolvedValueOnce([{ meals: 10, money: '12.50' }])
      .mockResolvedValueOnce([{ month: '2026-12', meals: 10 }])
      .mockResolvedValueOnce([]) } as unknown as DataSource;
    const service = new ImpactService(dataSource);
    const result = await service.getMine('client-only');
    expect(result.isEstimate).toBe(true);
    expect(result.totals.mealsSaved).toBe(10);
    expect(result.totals.foodKg).toBe(4.2);
    expect(result.totals.moneySavedTnd).toBe(12.5);
    expect((dataSource.query as jest.Mock).mock.calls.every((call) => call[1][0] === 'client-only')).toBe(true);
    expect((dataSource.query as jest.Mock).mock.calls[0][0]).toContain("r.status = 'COMPLETED'");
  });
});
