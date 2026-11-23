import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';
import { Listing } from './listing.interface';

const TZ = 'Africa/Tunis';

@Injectable()
export class ListingsService {
  constructor(
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,
  ) {}

  async findAll(lat?: number, lng?: number): Promise<Listing[]> {
    const offers = await this.offersRepository.find({
      where: {
        status: OfferStatus.ACTIVE,
        quantityAvailable: MoreThan(0),
      },
      relations: { shop: true },
      order: { createdAt: 'DESC' },
    });

    const distances = await this.getDistances(offers, lat, lng);

    const listings = offers.map((offer) =>
      this.toListing(offer, distances.get(offer.shop.id) ?? null),
    );

    if (distances.size > 0) {
      listings.sort(
        (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
      );
    }
    return listings;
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

  private toListing(offer: Offer, distanceKm: number | null): Listing {
    return {
      id: offer.id,
      title: offer.title,
      description: offer.description ?? '',
      price: Number(offer.discountedPrice),
      originalPrice: Number(offer.originalPrice),
      pickupTime: this.formatPickup(offer.pickupStart, offer.pickupEnd),
      location: `${offer.shop.name}, ${offer.shop.address}`,
      shopName: offer.shop.name,
      shopLogoUrl: offer.shop.imageUrl,
      imageUrl: offer.imageUrl,
      type: offer.type,
      quantityAvailable: offer.quantityAvailable,
      distanceKm,
    };
  }
  

  private formatPickup(start: Date, end: Date): string {
    const day = (d: Date) =>
      d.toLocaleDateString('fr-CA', { timeZone: TZ }); // format AAAA-MM-JJ
    const time = (d: Date) =>
      d.toLocaleTimeString('fr-FR', {
        timeZone: TZ,
        hour: '2-digit',
        minute: '2-digit',
      });

    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    let label: string;
    if (day(start) === day(now)) label = 'Aujourd’hui';
    else if (day(start) === day(tomorrow)) label = 'Demain';
    else label = day(start);

    return `${label} ${time(start)} - ${time(end)}`;
  }
}