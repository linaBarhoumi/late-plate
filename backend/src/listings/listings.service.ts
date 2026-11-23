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

  async findAll(): Promise<Listing[]> {
    const offers = await this.offersRepository.find({
      where: {
        status: OfferStatus.ACTIVE,
        quantityAvailable: MoreThan(0),
      },
      relations: { shop: true },
      order: { createdAt: 'DESC' },
    });

    return offers.map((offer) => this.toListing(offer));
  }

  private toListing(offer: Offer): Listing {
    return {
      id: offer.id,
      title: offer.title,
      description: offer.description ?? '',
      price: Number(offer.discountedPrice),
      originalPrice: Number(offer.originalPrice),
      pickupTime: this.formatPickup(offer.pickupStart, offer.pickupEnd),
      location: `${offer.shop.name}, ${offer.shop.address}`,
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