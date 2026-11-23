import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { formatPickup } from '../common/pickup-format';
import { OfferDetailDto } from './offer-detail.dto';
import { Offer } from './offer.entity';

@Injectable()
export class OffersService {
  constructor(
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,
  ) {}

  async findOne(id: string): Promise<OfferDetailDto> {
    const offer = await this.offersRepository.findOne({
      where: { id },
      relations: { shop: true },
    });
    if (!offer) {
      throw new NotFoundException(`Offre ${id} introuvable`);
    }

    // Coordonnées GPS du commerce (colonne PostGIS → deux nombres)
    const rows: { lat: number | null; lng: number | null }[] =
      await this.offersRepository.query(
        `SELECT ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng
         FROM shops WHERE id = $1`,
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
      pickupTime: formatPickup(offer.pickupStart, offer.pickupEnd),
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
}