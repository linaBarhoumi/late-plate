import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { Offer } from '../offers/offer.entity';
import { Shop } from '../shops/shop.entity';
import { User } from '../users/user.entity';
import { ListAdminOffersDto, ListAdminShopsDto } from './dto/admin-catalog.dto';

@Injectable()
export class AdminCatalogService {
  constructor(
    @InjectRepository(Shop) private readonly shopsRepository: Repository<Shop>,
    @InjectRepository(Offer) private readonly offersRepository: Repository<Offer>,
  ) {}

  async listShops(dto: ListAdminShopsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;

    const query = this.shopsRepository
      .createQueryBuilder('shop')
      .innerJoinAndSelect('shop.owner', 'owner');

    if (dto.search?.trim()) {
      const search = `%${dto.search.trim()}%`;
      query.andWhere(
        new Brackets((qb) => {
          qb.where('shop.name ILIKE :search', { search })
            .orWhere('shop.address ILIKE :search', { search })
            .orWhere('owner.email ILIKE :search', { search });
        }),
      );
    }

    const [shops, total] = await query
      .orderBy('shop.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      items: shops.map((shop) => ({
        id: shop.id,
        name: shop.name,
        category: shop.category,
        description: shop.description,
        address: shop.address,
        imageUrl: shop.imageUrl,
        createdAt: shop.createdAt,
        owner: this.toOwner(shop.owner),
      })),
      total,
      page,
      limit,
    };
  }

  async listOffers(dto: ListAdminOffersDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;

    const query = this.offersRepository
      .createQueryBuilder('offer')
      .innerJoinAndSelect('offer.shop', 'shop')
      .innerJoinAndSelect('shop.owner', 'owner');

    if (dto.status) {
      query.andWhere('offer.status = :status', { status: dto.status });
    }
    if (dto.shopId) {
      query.andWhere('shop.id = :shopId', { shopId: dto.shopId });
    }
    if (dto.search?.trim()) {
      const search = `%${dto.search.trim()}%`;
      query.andWhere(
        new Brackets((qb) => {
          qb.where('offer.title ILIKE :search', { search })
            .orWhere('shop.name ILIKE :search', { search })
            .orWhere('owner.email ILIKE :search', { search });
        }),
      );
    }

    const [offers, total] = await query
      .orderBy('offer.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      items: offers.map((offer) => ({
        id: offer.id,
        title: offer.title,
        type: offer.type,
        description: offer.description,
        diet: offer.diet,
        imageUrl: offer.imageUrl,
        status: offer.status,
        discountedPrice: Number(offer.discountedPrice),
        originalPrice: Number(offer.originalPrice),
        quantityAvailable: offer.quantityAvailable,
        pickupStart: offer.pickupStart,
        pickupEnd: offer.pickupEnd,
        createdAt: offer.createdAt,
        shop: { id: offer.shop.id, name: offer.shop.name },
        owner: this.toOwner(offer.shop.owner),
      })),
      total,
      page,
      limit,
    };
  }

  // Jamais de passwordHash : on choisit les champs exposés un par un
  private toOwner(owner: User) {
    return {
      id: owner.id,
      fullName: owner.fullName,
      isActive: owner.isActive,
    };
  }
}
