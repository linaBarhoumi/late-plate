
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { formatPickup } from '../common/pickup-format';

import { OfferDetailDto } from './offer-detail.dto';
import { Offer } from './offer.entity';
import { Shop } from '../shops/shop.entity';

import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';

import { CreateOfferDto } from './create-offer.dto';
import { UpdateOfferDto } from './update-offer.dto';
import { OfferStatus } from './offer-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';


@Injectable()
export class OffersService {
  constructor(
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,

    @InjectRepository(Shop)
    private readonly shopsRepository: Repository<Shop>,
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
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

    if (end <= start) {
      throw new BadRequestException(
        'La fin du retrait doit être après le début',
      );
    }
    if (end <= new Date()) {
      throw new BadRequestException(
        'Le créneau de retrait doit se terminer dans le futur',
      );
    }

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
      status: offer.status,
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

  // 3. Modifier une offre
  async update(
    id: string,
    dto: UpdateOfferDto,
    user: User,
  ): Promise<OfferDetailDto> {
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
        'Vous ne pouvez pas modifier cette offre',
      );
    }

    // Vérifier les dates, même si une seule date est modifiée
    const start = dto.pickupStart
      ? new Date(dto.pickupStart)
      : offer.pickupStart;

    const end = dto.pickupEnd
      ? new Date(dto.pickupEnd)
      : offer.pickupEnd;

    if (end <= start) {
      throw new BadRequestException(
        'La fin du retrait doit être après le début',
      );
    }
        if (dto.pickupEnd !== undefined && end <= new Date()) {
      throw new BadRequestException(
        'Le créneau de retrait doit se terminer dans le futur',
      );
    }

    // Vérifier les prix avec les nouvelles valeurs ou les valeurs existantes
    const discountedPrice =
      dto.discountedPrice ?? Number(offer.discountedPrice);

    const originalPrice =
      dto.originalPrice ?? Number(offer.originalPrice);

    if (discountedPrice > originalPrice) {
      throw new BadRequestException(
        'Le prix anti-gaspi ne peut pas dépasser le prix normal',
      );
    }

    // Appliquer uniquement les champs envoyés
    if (dto.title !== undefined) {
      offer.title = dto.title;
    }

    if (dto.description !== undefined) {
      offer.description = dto.description;
    }

    if (dto.discountedPrice !== undefined) {
      offer.discountedPrice = dto.discountedPrice.toFixed(3);
    }

    if (dto.originalPrice !== undefined) {
      offer.originalPrice = dto.originalPrice.toFixed(3);
    }

    if (dto.quantityAvailable !== undefined) {
      offer.quantityAvailable = dto.quantityAvailable;
    }

    if (dto.pickupStart !== undefined) {
      offer.pickupStart = start;
    }

    if (dto.pickupEnd !== undefined) {
      offer.pickupEnd = end;
    }

    if (dto.diet !== undefined) {
      offer.diet = dto.diet;
    }

    if (dto.imageUrl !== undefined) {
      offer.imageUrl = dto.imageUrl;
    }

    if (dto.type !== undefined) {
      offer.type = dto.type;
    }
    if (
      offer.status === OfferStatus.EXPIRED &&
      offer.pickupEnd > new Date() &&
      offer.quantityAvailable > 0
    ) {
      offer.status = OfferStatus.ACTIVE;
    }
    if (
      offer.status === OfferStatus.SOLD_OUT &&
      offer.quantityAvailable > 0 &&
      offer.pickupEnd > new Date()
    ) {
      offer.status = OfferStatus.ACTIVE;
    }

    await this.offersRepository.save(offer);

    return this.findOne(offer.id);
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

      const offer = await offersRepo.findOne({
        where: { id },
        relations: { shop: { owner: true } },
      });

      if (!offer) {
        throw new NotFoundException(`Offre ${id} introuvable`);
      }

      if (
        user.role !== UserRole.ADMIN &&
        offer.shop.owner.id !== user.id
      ) {
        throw new ForbiddenException(
          'Vous ne pouvez pas annuler cette offre',
        );
      }

      if (offer.status !== OfferStatus.ACTIVE) {
        throw new BadRequestException(
          'Seule une offre active peut être annulée',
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

      // 2) Les réservations en cours sur cette offre sont annulées aussi
      await reservationsRepo
        .createQueryBuilder()
        .update(Reservation)
        .set({ status: ReservationStatus.CANCELLED })
        .where('offer_id = :id', { id })
        .andWhere('status IN (:...statuses)', {
          statuses: [
            ReservationStatus.PENDING,
            ReservationStatus.CONFIRMED,
          ],
        })
        .execute();
    });

    return this.findOne(id);
  }
}
