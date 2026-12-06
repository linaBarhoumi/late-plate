import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { PointsService, pointsLevel } from './points.service';

describe('PointsService', () => {
  it('calculates Bronze, Silver and Gold progress', () => {
    expect(pointsLevel(0)).toEqual({ level: 'Bronze', nextLevel: 'Silver', pointsToNextLevel: 500, progressPercent: 0 });
    expect(pointsLevel(750)).toEqual({ level: 'Silver', nextLevel: 'Gold', pointsToNextLevel: 750, progressPercent: 25 });
    expect(pointsLevel(1500)).toEqual({ level: 'Gold', nextLevel: null, pointsToNextLevel: 0, progressPercent: 100 });
  });

  it('reads only the authenticated user balance and history', async () => {
    const dataSource = { query: jest.fn()
      .mockResolvedValueOnce([{ balance: 610 }])
      .mockResolvedValueOnce([{ id: 'tx-1', type: 'earn', points: 10, reason: 'completed-reservation', createdAt: new Date() }]) } as unknown as DataSource;
    const service = new PointsService(dataSource, {} as EventEmitter2);
    const result = await service.getMine('client-a');
    expect(result.balance).toBe(610);
    expect(result.level).toBe('Silver');
    expect((dataSource.query as jest.Mock).mock.calls.every((call) => call[1][0] === 'client-a')).toBe(true);
  });

  it('does not award a reservation twice', async () => {
    const manager = { query: jest.fn()
      .mockResolvedValueOnce([{ id: 'reservation-a', user_id: 'client-a', status: 'completed' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'already-earned' }]) };
    const dataSource = { transaction: jest.fn((callback) => callback(manager)) } as unknown as DataSource;
    const events = { emit: jest.fn() } as unknown as EventEmitter2;
    const service = new PointsService(dataSource, events);
    await service.awardReservation({ reservationId: 'reservation-a' });
    expect(manager.query).toHaveBeenCalledTimes(3);
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('creates a scoped compensating transaction on cancellation', async () => {
    const manager = { query: jest.fn().mockResolvedValueOnce([{ user_id: 'client-a' }]).mockResolvedValueOnce([]).mockResolvedValueOnce([]) };
    const dataSource = { transaction: jest.fn((callback) => callback(manager)) } as unknown as DataSource;
    const service = new PointsService(dataSource, {} as EventEmitter2);
    await service.reverseReservation('reservation-a');
    expect(manager.query.mock.calls[2][1]).toEqual(['client-a', 'reservation-a']);
    expect(manager.query.mock.calls[2][0]).toContain("'reversal'");
  });
});
