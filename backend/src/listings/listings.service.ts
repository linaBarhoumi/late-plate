import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';
import { resolveOfferAvailability } from '../offers/offer-availability';
import { Listing } from './listing.interface';
import { formatPickup } from '../common/pickup-format';
import { ListingFiltersDto, ListingSort } from './listing-filters.dto';

const FLASH_DEAL_WINDOW_MS = 24 * 60 * 60 * 1000;
const FLASH_DEAL_LIMIT = 4;

@Injectable()
export class ListingsService {
  constructor(
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,
  ) {}

  async findAll(
    lat?: number,
    lng?: number,
    filters: ListingFiltersDto = {},
    resultLimit?: number,
  ): Promise<Listing[]> {
    const now = new Date();

    const query = this.offersRepository
      .createQueryBuilder('offer')
      .innerJoinAndSelect('offer.shop', 'shop')
      // Les offres d'un marchand suspendu ne sont plus proposées
      .innerJoin('shop.owner', 'owner')
      .where('offer.status = :status', { status: OfferStatus.ACTIVE })
      .andWhere('owner.isActive = true')
      .andWhere('offer.quantityAvailable > 0')
      .andWhere('offer.pickupEnd > :now', { now })
      .andWhere('offer.pickupStart < offer.pickupEnd')
      .orderBy(
        filters.sort === ListingSort.PRICE_ASC
          ? 'offer.discountedPrice'
          : filters.sort === ListingSort.PRICE_DESC
            ? 'offer.discountedPrice'
            : 'offer.createdAt',
        filters.sort === ListingSort.PRICE_ASC ? 'ASC' : 'DESC',
      )
      .addOrderBy('offer.createdAt', 'DESC');

    if (filters.createdAfter) {
      query.andWhere('offer.createdAt >= :createdAfter', {
        createdAfter: filters.createdAfter,
      });
    }

    if (filters.createdBefore) {
      query.andWhere('offer.createdAt < :createdBefore', {
        createdBefore: filters.createdBefore,
      });
    }

    if (resultLimit !== undefined) {
      query.take(resultLimit);
    }

    if (filters.category) {
      query.andWhere('LOWER(shop.category) = LOWER(:category)', {
        category: filters.category,
      });
    }

    if (filters.diet) {
      query.andWhere('LOWER(offer.diet) = LOWER(:diet)', {
        diet: filters.diet,
      });
    }

    if (filters.type) {
      query.andWhere('offer.type = :type', { type: filters.type });
    }

    if (filters.maxPrice !== undefined) {
      query.andWhere('offer.discountedPrice <= :maxPrice', {
        maxPrice: filters.maxPrice,
      });
    }

    if (filters.search) {
      // On neutralise les caractères spéciaux de LIKE (% et _)
      const term = `%${filters.search.replace(/[\\%_]/g, '\\$&')}%`;
      query.andWhere(
        new Brackets((qb) => {
          qb.where('offer.title ILIKE :term')
            .orWhere('offer.description ILIKE :term')
            .orWhere('shop.name ILIKE :term');
        }),
        { term },
      );
    }

    const offers = await query.getMany();

    const availableOffers = offers.filter(
      (offer) => resolveOfferAvailability(offer, now).isAvailable,
    );

    const distances = await this.getDistances(availableOffers, lat, lng);

    const listings = availableOffers.map((offer) =>
      this.toListing(offer, distances.get(offer.shop.id) ?? null, now),
    );

    // Si la position est connue : les plus proches d'abord, sans distance à la fin
    if (lat !== undefined && lng !== undefined) {
      listings.sort(
        (a, b) =>
          (a.distanceKm ?? Number.POSITIVE_INFINITY) -
          (b.distanceKm ?? Number.POSITIVE_INFINITY),
      );
    }

    if (filters.sort) {
      const createdAtByOfferId = new Map(
        availableOffers.map((offer) => [offer.id, offer.createdAt]),
      );
      const priceDirection =
        filters.sort === ListingSort.PRICE_ASC ? 1 : -1;

      listings.sort((a, b) => {
        const priceDifference = (a.price - b.price) * priceDirection;
        if (priceDifference !== 0) return priceDifference;

        if (lat !== undefined && lng !== undefined) {
          const distanceDifference =
            (a.distanceKm ?? Number.POSITIVE_INFINITY) -
            (b.distanceKm ?? Number.POSITIVE_INFINITY);
          if (distanceDifference !== 0) return distanceDifference;
        }

        return (
          createdAtByOfferId.get(b.id)!.getTime() -
          createdAtByOfferId.get(a.id)!.getTime()
        );
      });
    }

    return listings;
  }

  async findFlashDeals(): Promise<Listing[]> {
    const now = new Date();
    const windowEnd = new Date(now.getTime() + FLASH_DEAL_WINDOW_MS);
    const offers = await this.offersRepository
      .createQueryBuilder('offer')
      .innerJoinAndSelect('offer.shop', 'shop')
      .innerJoin('shop.owner', 'owner')
      .where('offer.status = :status', { status: OfferStatus.ACTIVE })
      .andWhere('owner.isActive = true')
      .andWhere('offer.quantityAvailable > 0')
      .andWhere('offer.pickupEnd > :now', { now })
      .andWhere('offer.pickupEnd <= :windowEnd', { windowEnd })
      .andWhere('offer.pickupStart < offer.pickupEnd')
      .andWhere('offer.originalPrice > offer.discountedPrice')
      .orderBy('offer.pickupEnd', 'ASC')
      .addOrderBy('offer.createdAt', 'DESC')
      .take(FLASH_DEAL_LIMIT)
      .getMany();

    return offers
      .filter((offer) => {
        const originalPrice = Number(offer.originalPrice);
        const discountedPrice = Number(offer.discountedPrice);
        return (
          Number.isFinite(originalPrice) &&
          Number.isFinite(discountedPrice) &&
          originalPrice > discountedPrice &&
          resolveOfferAvailability(offer, now).isAvailable
        );
      })
      .map((offer) => this.toListing(offer, null, now));
  }

  private async getDistances(
    offers: Offer[],
    lat?: number,
    lng?: number,
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    if (lat === undefined || lng === undefined || offers.length === 0) {
      return result;
    }

    const shopIds = [...new Set(offers.map((o) => o.shop.id))];
    const rows: { id: string; km: string }[] = await this.offersRepository.query(
      `SELECT id,
              ST_Distance(location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000 AS km
       FROM shops
       WHERE id = ANY($3)`,
      [lng, lat, shopIds],
    );

    for (const row of rows) {
      result.set(row.id, Math.round(Number(row.km) * 10) / 10);
    }
    return result;
  }

  toListing(
    offer: Offer,
    distanceKm: number | null,
    now: Date = new Date(),
  ): Listing {
    const availability = resolveOfferAvailability(offer, now);
    return {
      id: offer.id,
      title: offer.title,
      description: offer.description ?? '',
      price: Number(offer.discountedPrice),
      originalPrice: Number(offer.originalPrice),
      pickupTime: formatPickup(offer.pickupStart, offer.pickupEnd),
      pickupEnd: offer.pickupEnd.toISOString(),
      location: `${offer.shop.name}, ${offer.shop.address}`,
      shopName: offer.shop.name,
      shopLogoUrl: offer.shop.imageUrl,
      shopCategory: offer.shop.category,
      imageUrl: offer.imageUrl,
      type: offer.type,
      diet: offer.diet,
      quantityAvailable: offer.quantityAvailable,
      distanceKm,
      status: availability.status,
      isAvailable: availability.isAvailable,
    };
  }
}
