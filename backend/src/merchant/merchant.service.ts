import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { User } from '../users/user.entity';
import { MerchantDashboardDto } from './merchant-dashboard.dto';

interface ReservationStatRow {
  status: ReservationStatus;
  count: string;
  units: string;
  revenue: string;
}

@Injectable()
export class MerchantService {
  constructor(
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
  ) {}

  async getDashboard(user: User): Promise<MerchantDashboardDto> {
    // 1) Offres réellement en vente (même règle que la liste publique)
    const activeOffers = await this.offersRepository
      .createQueryBuilder('offer')
      .innerJoin('offer.shop', 'shop')
      .innerJoin('shop.owner', 'owner')
      .where('owner.id = :userId', { userId: user.id })
      .andWhere('offer.status = :status', { status: OfferStatus.ACTIVE })
      .andWhere('offer.quantityAvailable > 0')
      .andWhere('offer.pickupEnd > :now', { now: new Date() })
      .getCount();

    // 2) Une seule requête : un total par statut de réservation
    const rows = await this.reservationsRepository
      .createQueryBuilder('reservation')
      .innerJoin('reservation.offer', 'offer')
      .innerJoin('offer.shop', 'shop')
      .innerJoin('shop.owner', 'owner')
      .select('reservation.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(reservation.quantity), 0)', 'units')
      .addSelect('COALESCE(SUM(reservation.totalPrice), 0)', 'revenue')
      .where('owner.id = :userId', { userId: user.id })
      .groupBy('reservation.status')
      .getRawMany<ReservationStatRow>();

    const byStatus = new Map(rows.map((row) => [row.status, row]));
    const countOf = (status: ReservationStatus): number =>
      Number(byStatus.get(status)?.count ?? 0);
    const completed = byStatus.get(ReservationStatus.COMPLETED);

    return {
      activeOffers,
      pendingReservations: countOf(ReservationStatus.PENDING),
      confirmedReservations: countOf(ReservationStatus.CONFIRMED),
      completedReservations: countOf(ReservationStatus.COMPLETED),
      unitsSaved: Number(completed?.units ?? 0),
      revenue: Math.round(Number(completed?.revenue ?? 0) * 1000) / 1000,
    };
  }
}