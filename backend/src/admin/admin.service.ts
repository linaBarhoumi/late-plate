import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { Shop } from '../shops/shop.entity';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';
import { AdminStatsDto } from './dto/admin-stats.dto';
import { AdminUserDto, AdminUserPageDto } from './dto/admin-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';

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
  ) {}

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

    if (user.role === UserRole.ADMIN) {
      throw new BadRequestException(
        'Un compte administrateur ne peut pas être suspendu',
      );
    }

    user.isActive = isActive;
    const saved = await this.usersRepository.save(user);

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