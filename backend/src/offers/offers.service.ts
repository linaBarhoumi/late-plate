import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import { formatPickup } from '../common/pickup-format';

import { OfferDetailDto } from './offer-detail.dto';
import { Offer } from './offer.entity';
import { Shop } from '../shops/shop.entity';
import { MerchantOfferDto } from './merchant-offer.dto';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';

import { CreateOfferDto } from './create-offer.dto';
import { UpdateOfferDto } from './update-offer.dto';
import { OfferStatus } from './offer-status.enum';
import { resolveOfferAvailability } from './offer-availability';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';

import { DeliveryStatus } from '../deliveries/delivery-status.enum';
import { cancelDeliveryAndPayment } from '../reservations/reservation-cancellation';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OFFER_CREATED } from '../notifications/notification-events';

@Injectable()
export class OffersService {
  constructor(
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,

    @InjectRepository(Shop)
    private readonly shopsRepository: Repository<Shop>,
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,

    private readonly dataSource: DataSource,

    private readonly eventEmitter: EventEmitter2,
  ) {}

  // 1. Créer une offre
  async create(
    dto: CreateOfferDto,
    user: User,
  ): Promise<OfferDetailDto> {
    const shop = await this.shopsRepository.findOne({
      where: { id: dto.shopId },
      relations: { owner: true },
    });

    if (!shop) {
      throw new NotFoundException('Commerce introuvable');
    }

    // Vérifier que le commerce appartient au marchand
    if (user.role !== UserRole.ADMIN && shop.owner.id !== user.id) {
      throw new ForbiddenException(
        'Ce commerce ne vous appartient pas',
      );
    }

    const start = new Date(dto.pickupStart);
    const end = new Date(dto.pickupEnd);
    this.validatePickupWindow(start, end);

    if (dto.discountedPrice > dto.originalPrice) {
      throw new BadRequestException(
        'Le prix anti-gaspi ne peut pas dépasser le prix normal',
      );
    }

    const offer = await this.offersRepository.save(
      this.offersRepository.create({
        shop: { id: shop.id },
        type: dto.type,
        title: dto.title,
        description: dto.description ?? null,
        discountedPrice: dto.discountedPrice.toFixed(3),
        originalPrice: dto.originalPrice.toFixed(3),
        quantityAvailable: dto.quantityAvailable,
        pickupStart: start,
        pickupEnd: end,
        diet: dto.diet ?? null,
        imageUrl: dto.imageUrl ?? null,
      }),
    );

    this.eventEmitter.emit(OFFER_CREATED, { offerId: offer.id });

    return this.findOne(offer.id);
  }

  // 2. Récupérer les détails d'une offre
  async findOne(id: string): Promise<OfferDetailDto> {
    const offer = await this.offersRepository.findOne({
      where: { id },
      relations: { shop: true },
    });

    if (!offer) {
      throw new NotFoundException(`Offre ${id} introuvable`);
    }

    const rows: { lat: number | null; lng: number | null }[] =
      await this.offersRepository.query(
        `SELECT ST_Y(location::geometry) AS lat,
                ST_X(location::geometry) AS lng
         FROM shops
         WHERE id = $1`,
        [offer.shop.id],
      );

    const lat = rows[0]?.lat ?? null;
    const lng = rows[0]?.lng ?? null;
    const availability = resolveOfferAvailability(offer);

    return {
      id: offer.id,
      type: offer.type,
      title: offer.title,
      description: offer.description ?? '',
      price: Number(offer.discountedPrice),
      originalPrice: Number(offer.originalPrice),
      quantityAvailable: offer.quantityAvailable,
      pickupTime: formatPickup(
        offer.pickupStart,
        offer.pickupEnd,
      ),
      pickupStart: offer.pickupStart.toISOString(),
      pickupEnd: offer.pickupEnd.toISOString(),
      diet: offer.diet,
      imageUrl: offer.imageUrl,
      status: availability.status,
      isAvailable: availability.isAvailable,
      createdAt: offer.createdAt.toISOString(),
      shop: {
        id: offer.shop.id,
        name: offer.shop.name,
        description: offer.shop.description,
        category: offer.shop.category,
        address: offer.shop.address,
        imageUrl: offer.shop.imageUrl,
        latitude: lat === null ? null : Number(lat),
        longitude: lng === null ? null : Number(lng),
      },
    };
  }

  // 2 bis. Offres de tous les commerces du marchand connecté
  async findMine(
    user: User,
    status?: OfferStatus,
  ): Promise<MerchantOfferDto[]> {
    const offers = await this.offersRepository
      .createQueryBuilder('offer')
      .innerJoinAndSelect('offer.shop', 'shop')
      .innerJoin('shop.owner', 'owner')
      .where('owner.id = :userId', { userId: user.id })
      .orderBy('offer.createdAt', 'DESC')
      .getMany();

    const now = new Date();

    const result = offers.map((offer): MerchantOfferDto => {
      const availability = resolveOfferAvailability(offer, now);
      return {
        id: offer.id,
        type: offer.type,
        title: offer.title,
        description: offer.description ?? '',
        price: Number(offer.discountedPrice),
        originalPrice: Number(offer.originalPrice),
        quantityAvailable: offer.quantityAvailable,
        pickupTime: formatPickup(offer.pickupStart, offer.pickupEnd),
        pickupStart: offer.pickupStart.toISOString(),
        pickupEnd: offer.pickupEnd.toISOString(),
        diet: offer.diet,
        imageUrl: offer.imageUrl,
        status: availability.status,
        isAvailable: availability.isAvailable,
        createdAt: offer.createdAt.toISOString(),
        shopId: offer.shop.id,
        shopName: offer.shop.name,
      };
    });

    return status ? result.filter((o) => o.status === status) : result;
  }

  // 3. Modifier une offre
  async update(
    id: string,
    dto: UpdateOfferDto,
    user: User,
  ): Promise<OfferDetailDto> {
    await this.dataSource.transaction(async (manager) => {
      const offersRepository = manager.getRepository(Offer);
      const reservationsRepository = manager.getRepository(Reservation);

      // All stock mutations lock the offer first, serializing edits with
      // reservation creation and cancellation/restoration.
      const offerWithOwner = await offersRepository.findOne({
        where: { id },
        relations: { shop: { owner: true } },
      });

      if (!offerWithOwner) {
        throw new NotFoundException(`Offre ${id} introuvable`);
      }

      if (
        user.role !== UserRole.ADMIN &&
        offerWithOwner.shop.owner.id !== user.id
      ) {
        throw new ForbiddenException(
          'Vous ne pouvez pas modifier cette offre',
        );
      }

      const offer = await offersRepository.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!offer) {
        throw new NotFoundException(`Offre ${id} introuvable`);
      }

      const start = dto.pickupStart
        ? new Date(dto.pickupStart)
        : offer.pickupStart;
      const end = dto.pickupEnd
        ? new Date(dto.pickupEnd)
        : offer.pickupEnd;
      this.validatePickupWindow(start, end);

      if (dto.pickupEnd !== undefined && end <= new Date()) {
        throw new BadRequestException(
          'Le créneau de retrait doit se terminer dans le futur',
        );
      }

      const discountedPrice =
        dto.discountedPrice ?? Number(offer.discountedPrice);
      const originalPrice =
        dto.originalPrice ?? Number(offer.originalPrice);

      if (discountedPrice > originalPrice) {
        throw new BadRequestException(
          'Le prix anti-gaspi ne peut pas dépasser le prix normal',
        );
      }

      if (dto.quantityAvailable !== undefined) {
        const reservationAggregate = await reservationsRepository
          .createQueryBuilder('reservation')
          .select(
            'COALESCE(SUM(reservation.quantity), 0)',
            'reservedQuantity',
          )
          .where('reservation.offer_id = :id', { id })
          .andWhere('reservation.status <> :cancelled', {
            cancelled: ReservationStatus.CANCELLED,
          })
          .getRawOne<{ reservedQuantity: string }>();

        const committedQuantity = Number(
          reservationAggregate?.reservedQuantity ?? 0,
        );
        if (dto.quantityAvailable < committedQuantity) {
          throw new ConflictException(
            `La quantité totale ne peut pas être inférieure aux ${committedQuantity} unités déjà réservées ou vendues`,
          );
        }

        // PATCH quantityAvailable means desired total capacity. The persisted
        // and returned field remains the number of units currently available.
        offer.quantityAvailable = dto.quantityAvailable - committedQuantity;
      }

      if (dto.title !== undefined) offer.title = dto.title;
      if (dto.description !== undefined) offer.description = dto.description;
      if (dto.discountedPrice !== undefined) {
        offer.discountedPrice = dto.discountedPrice.toFixed(3);
      }
      if (dto.originalPrice !== undefined) {
        offer.originalPrice = dto.originalPrice.toFixed(3);
      }
      if (dto.pickupStart !== undefined) offer.pickupStart = start;
      if (dto.pickupEnd !== undefined) offer.pickupEnd = end;
      if (dto.diet !== undefined) offer.diet = dto.diet;
      if (dto.imageUrl !== undefined) offer.imageUrl = dto.imageUrl;
      if (dto.type !== undefined) offer.type = dto.type;

      const stockCapacityChanged = dto.quantityAvailable !== undefined;
      const pickupWindowChanged =
        dto.pickupStart !== undefined || dto.pickupEnd !== undefined;

      if (
        offer.quantityAvailable === 0 &&
        offer.status === OfferStatus.ACTIVE
      ) {
        offer.status = OfferStatus.SOLD_OUT;
      } else if (
        offer.quantityAvailable > 0 &&
        ((offer.status === OfferStatus.SOLD_OUT && stockCapacityChanged) ||
          (offer.status === OfferStatus.EXPIRED && pickupWindowChanged)) &&
        offer.pickupEnd > new Date()
      ) {
        offer.status = OfferStatus.ACTIVE;
      }

      await offersRepository.save(offer);
    });

    return this.findOne(id);
  }

  // 4. Supprimer une offre
  async remove(
    id: string,
    user: User,
  ): Promise<void> {
    const offer = await this.offersRepository.findOne({
      where: { id },
      relations: { shop: { owner: true } },
    });

    if (!offer) {
      throw new NotFoundException(`Offre ${id} introuvable`);
    }

    // Vérifier que le marchand est propriétaire du commerce
    if (
      user.role !== UserRole.ADMIN &&
      offer.shop.owner.id !== user.id
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez pas supprimer cette offre',
      );
    }

    const reservationsCount = await this.reservationsRepository.count({
      where: { offer: { id } },
    });

    if (reservationsCount > 0) {
      throw new ConflictException(
        'Cette offre a des réservations : elle ne peut pas être supprimée. Annulez-la plutôt.',
      );
    }

    await this.offersRepository.remove(offer);
  }

  // 5. Annuler une offre (par son commerçant ou un admin)
  async cancel(id: string, user: User): Promise<OfferDetailDto> {
    await this.offersRepository.manager.transaction(async (manager) => {
      const offersRepo = manager.getRepository(Offer);
      const reservationsRepo = manager.getRepository(Reservation);

      const offerWithOwner = await offersRepo.findOne({
        where: { id },
        relations: { shop: { owner: true } },
      });

      if (!offerWithOwner) {
        throw new NotFoundException(`Offre ${id} introuvable`);
      }

      const offer = await offersRepo.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!offer) {
        throw new NotFoundException(`Offre ${id} introuvable`);
      }

      if (
        user.role !== UserRole.ADMIN &&
        offerWithOwner.shop.owner.id !== user.id
      ) {
        throw new ForbiddenException(
          'Vous ne pouvez pas annuler cette offre',
        );
      }

      if (
        offer.status !== OfferStatus.ACTIVE &&
        offer.status !== OfferStatus.SOLD_OUT
      ) {
        throw new BadRequestException(
          'Seule une offre active ou épuisée peut être annulée',
        );
      }

      // 1) L'offre passe à "cancelled"
      offer.status = OfferStatus.CANCELLED;
      await offersRepo.save(offer);

      // 2) Les réservations en cours sont annulées, sauf celles dont le
      //    livreur a déjà le panier : elles vont jusqu'au bout.
      const toCancel = await reservationsRepo
        .createQueryBuilder('reservation')
        .select('reservation.id', 'id')
        .where('reservation.offer_id = :id', { id })
        .andWhere('reservation.status IN (:...statuses)', {
          statuses: [
            ReservationStatus.PENDING,
            ReservationStatus.CONFIRMED,
          ],
        })
        .andWhere(
          'reservation.id NOT IN (SELECT reservation_id FROM deliveries WHERE status = :inTransit)',
          { inTransit: DeliveryStatus.PICKED_UP },
        )
        .getRawMany<{ id: string }>();

      const reservationIds = toCancel.map((row) => row.id);

      if (reservationIds.length > 0) {
        await reservationsRepo.update(
          { id: In(reservationIds) },
          { status: ReservationStatus.CANCELLED },
        );
        // 3) Leurs livraisons et leurs paiements sont clos aussi
        await cancelDeliveryAndPayment(manager, reservationIds);
      }
    });

    return this.findOne(id);
  }

  private validatePickupWindow(start: Date, end: Date): void {
    const now = new Date();
    if (
      !Number.isFinite(start.getTime()) ||
      start <= now
    ) {
      throw new BadRequestException('Le début du retrait doit être dans le futur');
    }
    if (!Number.isFinite(end.getTime()) || end <= now) {
      throw new BadRequestException('La fin du retrait doit être dans le futur');
    }
    if (end <= start) {
      throw new BadRequestException(
        'La fin du retrait doit être après le début',
      );
    }
  }
}
