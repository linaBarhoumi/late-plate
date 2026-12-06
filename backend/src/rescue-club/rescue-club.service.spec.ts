import { Repository, SelectQueryBuilder } from 'typeorm';
import { User } from '../users/user.entity';
import { RescuePointTransaction } from './rescue-point-transaction.entity';
import { RescueClubService } from './rescue-club.service';

const customer = { id: 'customer-1' } as User;

describe('RescueClubService', () => {
  const queryBuilder = {
    leftJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    getRawOne: jest.fn(),
  };
  const transactionsRepository = {
    createQueryBuilder: jest.fn(() => queryBuilder),
    findAndCount: jest.fn(),
  };
  const service = new RescueClubService(
    transactionsRepository as unknown as Repository<RescuePointTransaction>,
  );

  beforeEach(() => jest.clearAllMocks());

  it('summarizes only the authenticated customer ledger and returns numeric totals', async () => {
    queryBuilder.getRawOne.mockResolvedValue({
      pointsBalance: '20',
      completedPickups: '2',
      rescuedQuantity: '5',
    });

    await expect(service.getSummary(customer)).resolves.toEqual({
      pointsBalance: 20,
      completedPickups: 2,
      rescuedQuantity: 5,
    });
    expect(queryBuilder.where).toHaveBeenCalledWith(
      'pointTransaction.user_id = :userId',
      { userId: customer.id },
    );
  });

  it('returns a paginated ledger scoped to the authenticated customer', async () => {
    const createdAt = new Date('2026-12-01T12:00:00.000Z');
    transactionsRepository.findAndCount.mockResolvedValue([
      [
        {
          id: 'point-1',
          reservation: { id: 'reservation-1' },
          pointsDelta: 10,
          awardType: 'pickup_completed',
          createdAt,
        },
      ],
      1,
    ]);

    await expect(
      service.getLedger(customer, { page: 2, limit: 5 }),
    ).resolves.toEqual({
      items: [
        {
          id: 'point-1',
          reservationId: 'reservation-1',
          pointsDelta: 10,
          awardType: 'pickup_completed',
          createdAt,
        },
      ],
      total: 1,
      page: 2,
      limit: 5,
    });
    expect(transactionsRepository.findAndCount).toHaveBeenCalledWith({
      where: { user: { id: customer.id } },
      relations: { reservation: true },
      order: { createdAt: 'DESC' },
      skip: 5,
      take: 5,
    });
  });
});
