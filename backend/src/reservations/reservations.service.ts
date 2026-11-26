
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { Reservation } from './reservation.entity';
import { ReservationStatus } from './reservation-status.enum';

import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';

import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';

import { CreateReservationDto } from './dto/create-reservation.dto';
import { UpdateReservationStatusDto } from './dto/update-reservation-status.dto';

@Injectable()
export class ReservationsService {
  constructor(
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,

    private readonly dataSource: DataSource,
  ) {}

  // 1. Créer une réservation
  async create(dto: CreateReservationDto, user: User) {
    if (user.role !== UserRole.CLIENT) {
      throw new ForbiddenException(
        'Seuls les clients peuvent créer une réservation',
      );
    }

    const reservationId = await this.dataSource.transaction(
      async (manager) => {
        const offersRepository = manager.getRepository(Offer);
        const reservationsRepository =
          manager.getRepository(Reservation);

        // Verrouiller l'offre pendant la réservation
        const offer = await offersRepository.findOne({
          where: { id: dto.offerId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!offer) {
          throw new NotFoundException('Offre introuvable');
        }

        if (offer.status !== OfferStatus.ACTIVE) {
          throw new BadRequestException(
            'Cette offre n’est plus disponible',
          );
        }

        if (offer.pickupEnd <= new Date()) {
          throw new BadRequestException(
            'Cette offre a expiré',
          );
        }

        if (dto.quantity > offer.quantityAvailable) {
          throw new BadRequestException(
            `Stock insuffisant. Quantité disponible : ${offer.quantityAvailable}`,
          );
        }

        const unitPrice = Number(offer.discountedPrice);
        const totalPrice = unitPrice * dto.quantity;

        const reservation = reservationsRepository.create({
          user: { id: user.id },
          offer: { id: offer.id },
          quantity: dto.quantity,
          unitPrice: unitPrice.toFixed(3),
          totalPrice: totalPrice.toFixed(3),
          status: ReservationStatus.PENDING,
        });

        // Diminuer le stock
        offer.quantityAvailable -= dto.quantity;
        if (offer.quantityAvailable === 0) {
          offer.status = OfferStatus.SOLD_OUT;
        }

        await offersRepository.save(offer);

        const savedReservation =
          await reservationsRepository.save(reservation);

        return savedReservation.id;
      },
    );

    // Relire après la fin de la transaction
    return this.findOne(reservationId, user);
  }

  // 2. Consulter les réservations accessibles à l'utilisateur
  async findAll(user: User) {
    const query = this.reservationsRepository
      .createQueryBuilder('reservation')
      .leftJoinAndSelect('reservation.user', 'user')
      .leftJoinAndSelect('reservation.offer', 'offer')
      .leftJoinAndSelect('offer.shop', 'shop')
      .leftJoinAndSelect('shop.owner', 'owner');

    if (user.role === UserRole.CLIENT) {
      query.where('user.id = :userId', {
        userId: user.id,
      });
    } else if (user.role === UserRole.MERCHANT) {
      query.where('owner.id = :userId', {
        userId: user.id,
      });
    } else if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Vous ne pouvez pas consulter les réservations',
      );
    }

    const reservations = await query
      .orderBy('reservation.createdAt', 'DESC')
      .getMany();

    return reservations.map((reservation) =>
      this.toResponse(reservation),
    );
  }

  // 3. Consulter une réservation précise
  async findOne(id: string, user: User) {
    const reservation = await this.reservationsRepository.findOne({
      where: { id },
      relations: {
        user: true,
        offer: {
          shop: {
            owner: true,
          },
        },
      },
    });

    if (!reservation) {
      throw new NotFoundException(
        'Réservation introuvable',
      );
    }

    this.checkAccess(reservation, user);

    return this.toResponse(reservation);
  }

  // 4. Modifier le statut d'une réservation
  async updateStatus(
    id: string,
    dto: UpdateReservationStatusDto,
    user: User,
  ) {
    if (
      user.role !== UserRole.MERCHANT &&
      user.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Seuls les marchands et administrateurs peuvent modifier le statut',
      );
    }

    const reservationId = await this.dataSource.transaction(
      async (manager) => {
        const repository = manager.getRepository(Reservation);
        const offersRepository = manager.getRepository(Offer);

        const reservation = await repository.findOne({
          where: { id },
          relations: {
            user: true,
            offer: {
              shop: {
                owner: true,
              },
            },
          },
          lock: { mode: 'pessimistic_write' },
        });

        if (!reservation) {
          throw new NotFoundException(
            'Réservation introuvable',
          );
        }

        this.checkAccess(reservation, user);

        if (
          reservation.status === ReservationStatus.CANCELLED ||
          reservation.status === ReservationStatus.COMPLETED
        ) {
          throw new BadRequestException(
            'Cette réservation est déjà terminée ou annulée',
          );
        }

        const allowedTransitions: Record<
          ReservationStatus,
          ReservationStatus[]
        > = {
          [ReservationStatus.PENDING]: [
            ReservationStatus.CONFIRMED,
            ReservationStatus.CANCELLED,
          ],
          [ReservationStatus.CONFIRMED]: [
            ReservationStatus.COMPLETED,
            ReservationStatus.CANCELLED,
          ],
          [ReservationStatus.CANCELLED]: [],
          [ReservationStatus.COMPLETED]: [],
        };

        if (
          !allowedTransitions[reservation.status].includes(dto.status)
        ) {
          throw new BadRequestException(
            'Transition de statut non autorisée',
          );
        }

        // Restituer le stock si la réservation est annulée
        if (dto.status === ReservationStatus.CANCELLED) {
          const offer = await offersRepository.findOne({
            where: { id: reservation.offer.id },
            lock: { mode: 'pessimistic_write' },
          });

          if (offer) {
            offer.quantityAvailable += reservation.quantity;
            if (
              offer.status === OfferStatus.SOLD_OUT &&
              offer.pickupEnd > new Date()
            ) {
              offer.status = OfferStatus.ACTIVE;
            }
            await offersRepository.save(offer);
          }
          
        }

        reservation.status = dto.status;

        const saved = await repository.save(reservation);

        return saved.id;
      },
    );

    // Relire après la fin de la transaction
    return this.findOne(reservationId, user);
  }

  // 5. Annuler une réservation
  async remove(id: string, user: User): Promise<void> {
    if (
      user.role !== UserRole.CLIENT &&
      user.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez pas annuler cette réservation',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Reservation);
      const offersRepository = manager.getRepository(Offer);

      const reservation = await repository.findOne({
        where: { id },
        relations: {
          user: true,
          offer: true,
        },
        lock: { mode: 'pessimistic_write' },
      });

      if (!reservation) {
        throw new NotFoundException(
          'Réservation introuvable',
        );
      }

      if (
        user.role !== UserRole.ADMIN &&
        reservation.user.id !== user.id
      ) {
        throw new ForbiddenException(
          'Cette réservation ne vous appartient pas',
        );
      }

      if (
        reservation.status === ReservationStatus.CANCELLED ||
        reservation.status === ReservationStatus.COMPLETED
      ) {
        throw new BadRequestException(
          'Cette réservation ne peut plus être annulée',
        );
      }

      const offer = await offersRepository.findOne({
        where: { id: reservation.offer.id },
        lock: { mode: 'pessimistic_write' },
      });

      if (offer) {
        offer.quantityAvailable += reservation.quantity;
        if (
              offer.status === OfferStatus.SOLD_OUT &&
              offer.pickupEnd > new Date()
            ) {
              offer.status = OfferStatus.ACTIVE;
            }
        await offersRepository.save(offer);
      }

      // Conserver la réservation dans l'historique
      reservation.status = ReservationStatus.CANCELLED;

      await repository.save(reservation);
    });
  }

  // 6. Vérifier les droits d'accès
  private checkAccess(
    reservation: Reservation,
    user: User,
  ): void {
    const isClient = reservation.user.id === user.id;

    const isMerchant =
      reservation.offer.shop.owner.id === user.id;

    const isAdmin = user.role === UserRole.ADMIN;

    if (!isClient && !isMerchant && !isAdmin) {
      throw new ForbiddenException(
        'Vous ne pouvez pas accéder à cette réservation',
      );
    }
  }

  // 7. Préparer la réponse sans exposer le mot de passe
  private toResponse(reservation: Reservation) {
    return {
      id: reservation.id,
      quantity: reservation.quantity,
      unitPrice: Number(reservation.unitPrice),
      totalPrice: Number(reservation.totalPrice),
      status: reservation.status,
      createdAt: reservation.createdAt,

      client: {
        id: reservation.user.id,
        fullName: reservation.user.fullName,
      },

      offer: {
        id: reservation.offer.id,
        title: reservation.offer.title,
        pickupStart: reservation.offer.pickupStart,
        pickupEnd: reservation.offer.pickupEnd,

        shop: {
          id: reservation.offer.shop.id,
          name: reservation.offer.shop.name,
        },
      },
    };
  }
}
