import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Listing } from '../listings/listing.interface';
import { ListingsService } from '../listings/listings.service';
import { Offer } from '../offers/offer.entity';
import { User } from '../users/user.entity';
import { Favorite } from './favorite.entity';

@Injectable()
export class FavoritesService {
  constructor(
    @InjectRepository(Favorite)
    private readonly favoritesRepository: Repository<Favorite>,
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,
    private readonly listingsService: ListingsService,
  ) {}

  async add(user: User, offerId: string): Promise<void> {
    const offer = await this.offersRepository.findOne({
      where: { id: offerId },
    });
    if (!offer) {
      throw new NotFoundException('Offre introuvable');
    }

    // Si le favori existe déjà, la base ignore l'insertion (pas d'erreur)
    await this.favoritesRepository
      .createQueryBuilder()
      .insert()
      .into(Favorite)
      .values({ user: { id: user.id }, offer: { id: offer.id } })
      .orIgnore()
      .execute();
  }

  async findAll(user: User): Promise<Listing[]> {
    const now = new Date();
    const favorites = await this.favoritesRepository.find({
      where: { user: { id: user.id } },
      relations: { offer: { shop: true } },
      order: { createdAt: 'DESC' },
    });

    return favorites.map((favorite) =>
      this.listingsService.toListing(favorite.offer, null, now),
    );
  }

  async remove(user: User, offerId: string): Promise<void> {
    await this.favoritesRepository
      .createQueryBuilder()
      .delete()
      .from(Favorite)
      .where('user_id = :userId AND offer_id = :offerId', {
        userId: user.id,
        offerId,
      })
      .execute();
  }
}
