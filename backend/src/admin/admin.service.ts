import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Brackets, MoreThanOrEqual, Repository } from 'typeorm';
import { AdminAuditLog } from './admin-audit-log.entity';
import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { Shop } from '../shops/shop.entity';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';
import { Payment } from '../payments/payment.entity';
import { AdminStatsDto } from './dto/admin-stats.dto';
import { AdminUserDto, AdminUserPageDto } from './dto/admin-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { ListAdminReservationsDto } from './dto/list-admin-reservations.dto';

// Résultat d'un "SELECT champ, COUNT(*) ... GROUP BY champ"
type CountRow = { key: string; count: string };

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Shop)
    private readonly shopsRepository: Repository<Shop>,
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
    @InjectRepository(AdminAuditLog)
    private readonly auditRepository: Repository<AdminAuditLog>,
  ) {}

  async getDashboard() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - 6);
    weekStart.setHours(0, 0, 0, 0);
    const previousWeekStart = new Date(weekStart); previousWeekStart.setDate(previousWeekStart.getDate() - 7);
    const previousMonthStart = new Date(monthStart); previousMonthStart.setMonth(previousMonthStart.getMonth() - 1);
    const [stats, completedWeek, completedMonth, revenueWeek, revenueMonth, reservationsWeek, reservationsMonth, reservationsPreviousWeek, reservationsPreviousMonth, trend, recentReservations, recentOffers, recentActions] = await Promise.all([
      this.getStats(),
      this.reservationsRepository.count({ where: { status: ReservationStatus.COMPLETED, updatedAt: MoreThanOrEqual(weekStart) } }),
      this.reservationsRepository.count({ where: { status: ReservationStatus.COMPLETED, updatedAt: MoreThanOrEqual(monthStart) } }),
      this.completedRevenueSince(weekStart),
      this.completedRevenueSince(monthStart),
      this.reservationsRepository.count({ where: { createdAt: MoreThanOrEqual(weekStart) } }),
      this.reservationsRepository.count({ where: { createdAt: MoreThanOrEqual(monthStart) } }),
      this.reservationsRepository.count({ where: { createdAt: Between(previousWeekStart, weekStart) } }),
      this.reservationsRepository.count({ where: { createdAt: Between(previousMonthStart, monthStart) } }),
      this.reservationsRepository.createQueryBuilder('r').select("to_char(date_trunc('day', r.created_at), 'YYYY-MM-DD')", 'day').addSelect('COUNT(*)', 'count').where('r.created_at >= :start', { start: weekStart }).groupBy("date_trunc('day', r.created_at)").orderBy("date_trunc('day', r.created_at)", 'ASC').getRawMany<{ day: string; count: string }>(),
      this.reservationsRepository.createQueryBuilder('r').leftJoin('r.user', 'customer').leftJoin('r.offer', 'offer').leftJoin('offer.shop', 'shop').select(['r.id AS id', 'r.status AS status', 'r.created_at AS "createdAt"', 'r.total_price AS "totalPrice"', 'customer.full_name AS "customerName"', 'offer.title AS "offerTitle"', 'shop.name AS "shopName"']).orderBy('r.created_at', 'DESC').limit(8).getRawMany(),
      this.offersRepository.createQueryBuilder('o').leftJoin('o.shop', 's').select(['o.id AS id', 'o.title AS title', 'o.status AS status', 'o.created_at AS "createdAt"', 's.name AS "shopName"']).orderBy('o.created_at', 'DESC').limit(8).getRawMany(),
      this.listRecentAuditActions(),
    ]);
    const reservationTrend = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(weekStart); day.setDate(day.getDate() + index);
      const date = day.toISOString().slice(0, 10);
      return { date, count: Number(trend.find((row) => row.day === date)?.count ?? 0) };
    });
    return { ...stats, completedWeek, completedMonth, revenueWeek, revenueMonth, reservationsWeek, reservationsMonth, reservationsPreviousWeek, reservationsPreviousMonth, reservationTrend, recentReservations, recentOffers, recentActions };
  }

  private async completedRevenueSince(date: Date): Promise<number> {
    const row = await this.reservationsRepository.createQueryBuilder('r')
      .select('COALESCE(SUM(r.total_price), 0)', 'revenue')
      .where('r.status = :status', { status: ReservationStatus.COMPLETED })
      .andWhere('r.updated_at >= :date', { date })
      .getRawOne<{ revenue: string }>();
    return Number(row?.revenue ?? 0);
  }

  async getPlatformCounts() {
    const [usersByRole, shops, activeOffers, reservations] = await Promise.all([
      this.usersRepository.createQueryBuilder('u').select('u.role', 'key').addSelect('COUNT(*)', 'count').groupBy('u.role').getRawMany<CountRow>(),
      this.shopsRepository.count(),
      this.offersRepository.count({ where: { status: OfferStatus.ACTIVE } }),
      this.reservationsRepository.createQueryBuilder('r').select('r.status', 'key').addSelect('COUNT(*)', 'count').groupBy('r.status').getRawMany<CountRow>(),
    ]);
    return { usersByRole: this.toCounts(Object.values(UserRole), usersByRole), shops, activeOffers, reservationsByStatus: this.toCounts(Object.values(ReservationStatus), reservations) };
  }

  async listReservations(query: ListAdminReservationsDto) {
    const page = query.page ?? 1; const limit = Math.min(query.limit ?? 20, 50);
    const qb = this.reservationsRepository.createQueryBuilder('r').leftJoin('r.user', 'customer').leftJoin('r.offer', 'offer').leftJoin('offer.shop', 'shop')
      .leftJoin('deliveries', 'delivery', 'delivery.reservation_id = r.id');
    if (query.status) qb.andWhere('r.status = :status', { status: query.status });
    if (query.from) qb.andWhere('r.created_at >= :from', { from: query.from });
    if (query.to) qb.andWhere('r.created_at <= :to', { to: query.to });
    if (query.search?.trim()) {
      const search = `%${query.search.trim()}%`;
      qb.andWhere(new Brackets((where) => where.where('customer.fullName ILIKE :search').orWhere('offer.title ILIKE :search').orWhere('shop.name ILIKE :search')), { search });
    }
    const total = await qb.getCount();
    const items = await qb.select(['r.id AS id', 'r.status AS status', 'r.quantity AS quantity', 'r.total_price AS "totalPrice"', 'r.fulfillment_type AS "fulfillmentType"', 'r.created_at AS "createdAt"', 'customer.id AS "customerId"', 'customer.full_name AS "customerName"', 'customer.email AS "customerEmail"', 'offer.id AS "offerId"', 'offer.title AS "offerTitle"', 'shop.id AS "shopId"', 'shop.name AS "shopName"', 'delivery.status AS "deliveryStatus"', 'delivery.delivery_fee AS "deliveryFee"', 'delivery.delivery_address AS "deliveryAddress"'])
      .addSelect((sub) => sub.select('payment.method').from(Payment, 'payment').where('payment.reservation_id = r.id').orderBy('payment.created_at', 'DESC').limit(1), 'paymentMethod')
      .addSelect((sub) => sub.select('payment.status').from(Payment, 'payment').where('payment.reservation_id = r.id').orderBy('payment.created_at', 'DESC').limit(1), 'paymentStatus')
      .addSelect((sub) => sub.select('payment.amount').from(Payment, 'payment').where('payment.reservation_id = r.id').orderBy('payment.created_at', 'DESC').limit(1), 'paymentAmount')
      .orderBy('r.created_at', 'DESC').skip((page - 1) * limit).take(limit).getRawMany();
    return { items, total, page, limit };
  }

  async listRecentAuditActions() {
    const rows = await this.auditRepository.find({ relations: { admin: true }, order: { createdAt: 'DESC' }, take: 10 });
    return rows.map(({ id, action, targetType, targetId, details, createdAt, admin }) => ({ id, action, targetType, targetId, details, createdAt, admin: { id: admin.id, fullName: admin.fullName } }));
  }

  async auditAction(admin: User, action: string, targetType: string, targetId: string, details: Record<string, unknown> = {}) {
    await this.auditRepository.save(this.auditRepository.create({ admin: { id: admin.id } as User, action, targetType, targetId, details }));
  }

  // 1. Statistiques globales
  async getStats(): Promise<AdminStatsDto> {
    const [
      usersByRole,
      suspendedUsers,
      shops,
      offersByStatus,
      reservationsByStatus,
      revenueRow,
    ] = await Promise.all([
      this.usersRepository
        .createQueryBuilder('u')
        .select('u.role', 'key')
        .addSelect('COUNT(*)', 'count')
        .groupBy('u.role')
        .getRawMany<CountRow>(),
      this.usersRepository.count({ where: { isActive: false } }),
      this.shopsRepository.count(),
      this.offersRepository
        .createQueryBuilder('o')
        .select('o.status', 'key')
        .addSelect('COUNT(*)', 'count')
        .groupBy('o.status')
        .getRawMany<CountRow>(),
      this.reservationsRepository
        .createQueryBuilder('r')
        .select('r.status', 'key')
        .addSelect('COUNT(*)', 'count')
        .groupBy('r.status')
        .getRawMany<CountRow>(),
      this.reservationsRepository
        .createQueryBuilder('r')
        .select('COALESCE(SUM(r.total_price), 0)', 'revenue')
        .where('r.status = :completed', {
          completed: ReservationStatus.COMPLETED,
        })
        .getRawOne<{ revenue: string }>(),
    ]);

    return {
      usersByRole: this.toCounts(Object.values(UserRole), usersByRole),
      suspendedUsers,
      shops,
      offersByStatus: this.toCounts(Object.values(OfferStatus), offersByStatus),
      reservationsByStatus: this.toCounts(
        Object.values(ReservationStatus),
        reservationsByStatus,
      ),
      revenue: Number(revenueRow?.revenue ?? 0),
    };
  }

  // 2. Liste paginée des utilisateurs
  async listUsers(query: ListUsersQueryDto): Promise<AdminUserPageDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.usersRepository.createQueryBuilder('user');

    if (query.role) {
      qb.andWhere('user.role = :role', { role: query.role });
    }
    if (query.isActive !== undefined) {
      qb.andWhere('user.isActive = :isActive', { isActive: query.isActive });
    }
    const search = query.search?.trim();
    if (search) {
      qb.andWhere(
        new Brackets((inner) => {
          inner
            .where('user.email ILIKE :search')
            .orWhere('user.fullName ILIKE :search');
        }),
        { search: `%${search}%` },
      );
    }

    const [users, total] = await qb
      .orderBy('user.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      items: users.map((user) => this.toAdminUser(user)),
      total,
      page,
      limit,
    };
  }

  // 3. Suspendre ou réactiver un compte
  async updateUserStatus(
    id: string,
    isActive: boolean,
    admin: User,
  ): Promise<AdminUserDto> {
    if (id === admin.id) {
      throw new BadRequestException(
        'Vous ne pouvez pas modifier l’état de votre propre compte',
      );
    }

    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    const statusChanged = user.isActive !== isActive;

    if (user.role === UserRole.ADMIN && user.isActive && !isActive) {
      const activeAdmins = await this.usersRepository.count({ where: { role: UserRole.ADMIN, isActive: true } });
      if (activeAdmins <= 1) {
        throw new BadRequestException('Le dernier administrateur actif ne peut pas être suspendu');
      }
    }

    user.isActive = isActive;
    const saved = await this.usersRepository.save(user);
    if (statusChanged) await this.auditAction(admin, isActive ? 'user.reactivated' : 'user.suspended', 'user', saved.id, { role: saved.role });

    return this.toAdminUser(saved);
  }

  // Met à zéro les valeurs absentes (un statut sans ligne doit afficher 0)
  private toCounts(
    knownValues: string[],
    rows: CountRow[],
  ): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const value of knownValues) {
      counts[value] = 0;
    }
    for (const row of rows) {
      counts[row.key] = Number(row.count);
    }
    return counts;
  }

  // Jamais de mot de passe dans une réponse
  private toAdminUser(user: User): AdminUserDto {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
