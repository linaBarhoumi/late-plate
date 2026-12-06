import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { ListRescuePointsDto } from './dto/list-rescue-points.dto';
import {
  PICKUP_COMPLETION_AWARD,
  RescuePointTransaction,
} from './rescue-point-transaction.entity';

@Injectable()
export class RescueClubService {
  constructor(
    @InjectRepository(RescuePointTransaction)
    private readonly transactionsRepository: Repository<RescuePointTransaction>,
  ) {}

  async getSummary(user: User) {
    const raw = await this.transactionsRepository
      .createQueryBuilder('pointTransaction')
      .leftJoin('pointTransaction.reservation', 'reservation')
      .select('COALESCE(SUM(pointTransaction.pointsDelta), 0)', 'pointsBalance')
      .addSelect(
        'COUNT(CASE WHEN pointTransaction.awardType = :pickupAward THEN pointTransaction.id END)',
        'completedPickups',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN pointTransaction.awardType = :pickupAward THEN reservation.quantity ELSE 0 END), 0)',
        'rescuedQuantity',
      )
      .where('pointTransaction.user_id = :userId', { userId: user.id })
      .setParameter('pickupAward', PICKUP_COMPLETION_AWARD)
      .getRawOne<{
        pointsBalance: string | number;
        completedPickups: string | number;
        rescuedQuantity: string | number;
      }>();

    return {
      pointsBalance: Number(raw?.pointsBalance ?? 0),
      completedPickups: Number(raw?.completedPickups ?? 0),
      rescuedQuantity: Number(raw?.rescuedQuantity ?? 0),
    };
  }

  async getLedger(user: User, dto: ListRescuePointsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const [rows, total] = await this.transactionsRepository.findAndCount({
      where: { user: { id: user.id } },
      relations: { reservation: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      items: rows.map((row) => ({
        id: row.id,
        reservationId: row.reservation.id,
        pointsDelta: row.pointsDelta,
        awardType: row.awardType,
        createdAt: row.createdAt,
      })),
      total,
      page,
      limit,
    };
  }
}
