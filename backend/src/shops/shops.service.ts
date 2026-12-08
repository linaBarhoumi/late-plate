import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Shop } from './shop.entity';
import { Reservation } from '../reservations/reservation.entity';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';

import { CreateShopDto } from './dto/create-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { ShopDetailDto } from './dto/shop-detail.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SHOP_CREATED } from '../notifications/notification-events';

@Injectable()
export class ShopsService {
  constructor(
    @InjectRepository(Shop)
    private readonly shopsRepository: Repository<Shop>,

    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,

    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findRecent(): Promise<Array<Pick<Shop, 'name' | 'category'>>> {
    const shops = await this.shopsRepository.find({
      where: { owner: { isActive: true } },
      relations: { owner: true },
      order: { createdAt: 'DESC' },
      take: 8,
    });
    return shops.map(({ name, category }) => ({ name, category }));
  }

  async findCreatedBetween(start: Date, end: Date): Promise<Array<Pick<Shop, 'name' | 'category' | 'createdAt'>>> {
    const shops = await this.shopsRepository
      .createQueryBuilder('shop')
      .innerJoin('shop.owner', 'owner')
      .where('owner.isActive = :isActive', { isActive: true })
      .andWhere('shop.createdAt >= :start AND shop.createdAt < :end', { start, end })
      .select(['shop.name', 'shop.category', 'shop.createdAt'])
      .orderBy('shop.createdAt', 'DESC')
      .take(5)
      .getMany();
    return shops.map(({ name, category, createdAt }) => ({ name, category, createdAt }));
  }

  async searchForChatbot(query?: string, category?: string) {
    const term = query?.trim();
    const kind = category?.trim();
    const rows: Array<{
      name: string;
      category: string | null;
      address: string;
      description: string | null;
      availableOffers: string | number;
    }> = await this.shopsRepository.query(
      `SELECT shop.name,
              shop.category,
              shop.address,
              LEFT(COALESCE(shop.description, ''), 240) AS description,
              (SELECT COUNT(*)::int
               FROM offers offer
               WHERE offer.shop_id = shop.id
                 AND offer.status = 'active'
                 AND offer.quantity_available > 0
                 AND offer.pickup_end > NOW()
                 AND offer.pickup_start < offer.pickup_end) AS "availableOffers"
       FROM shops shop
       INNER JOIN users owner ON owner.id = shop.owner_id
       WHERE owner.is_active = true
         AND ($1::text IS NULL OR shop.name ILIKE $2 OR shop.category ILIKE $2 OR shop.address ILIKE $2 OR shop.description ILIKE $2)
         AND ($3::text IS NULL OR LOWER(shop.category) = LOWER($3))
       ORDER BY shop.name ASC
       LIMIT 8`,
      [term || null, term ? `%${term}%` : null, kind || null],
    );

    return rows.map((row) => ({
      name: row.name,
      category: row.category,
      address: row.address,
      description: row.description,
      availableOffers: Number(row.availableOffers),
    }));
  }

  // 1. Créer un commerce (le propriétaire est l'utilisateur connecté)
  async create(dto: CreateShopDto, user: User): Promise<ShopDetailDto> {
    const rows: { id: string }[] = await this.shopsRepository.query(
      `INSERT INTO shops
         (name, description, category, address, image_url, owner_id, location)
       VALUES
         ($1, $2, $3, $4, $5, $6,
          ST_SetSRID(ST_MakePoint($7, $8), 4326)::geography)
       RETURNING id`,
      [
        dto.name,
        dto.description ?? null,
        dto.category ?? null,
        dto.address,
        dto.imageUrl ?? null,
        user.id,
        dto.longitude,
        dto.latitude,
      ],
    );

    this.eventEmitter.emit(SHOP_CREATED, { shopId: rows[0].id });

    return this.findOne(rows[0].id);
  }

  // 2. Les commerces du commerçant connecté
  async findMine(user: User): Promise<ShopDetailDto[]> {
    const shops = await this.shopsRepository.find({
      where: { owner: { id: user.id } },
      relations: { owner: true },
      order: { createdAt: 'DESC' },
    });

    const coords = await this.getCoordinates(shops.map((s) => s.id));

    return shops.map((shop) => this.toDetail(shop, coords.get(shop.id)));
  }

  // 3. Détail d'un commerce (public)
  async findOne(id: string): Promise<ShopDetailDto> {
    const shop = await this.shopsRepository.findOne({
      where: { id },
      relations: { owner: true },
    });

    if (!shop) {
      throw new NotFoundException(`Commerce ${id} introuvable`);
    }

    const coords = await this.getCoordinates([shop.id]);

    return this.toDetail(shop, coords.get(shop.id));
  }

  // 4. Modifier un commerce
  async update(
    id: string,
    dto: UpdateShopDto,
    user: User,
  ): Promise<ShopDetailDto> {
    const shop = await this.getOwnedShop(id, user, 'modifier');

    // latitude et longitude vont toujours ensemble
    if ((dto.latitude === undefined) !== (dto.longitude === undefined)) {
      throw new BadRequestException(
        'latitude et longitude doivent être envoyées ensemble',
      );
    }

    // On ne met à jour que les champs envoyés
    const fields: Partial<
      Pick<Shop, 'name' | 'description' | 'category' | 'address' | 'imageUrl'>
    > = {};

    if (dto.name !== undefined) fields.name = dto.name;
    if (dto.description !== undefined) fields.description = dto.description;
    if (dto.category !== undefined) fields.category = dto.category;
    if (dto.address !== undefined) fields.address = dto.address;
    if (dto.imageUrl !== undefined) fields.imageUrl = dto.imageUrl;

    if (Object.keys(fields).length > 0) {
      await this.shopsRepository.update(shop.id, fields);
    }

    if (dto.latitude !== undefined && dto.longitude !== undefined) {
      await this.shopsRepository.query(
        `UPDATE shops
         SET location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
         WHERE id = $3`,
        [dto.longitude, dto.latitude, shop.id],
      );
    }

    return this.findOne(shop.id);
  }

  // 5. Supprimer un commerce
  async remove(id: string, user: User): Promise<void> {
    const shop = await this.getOwnedShop(id, user, 'supprimer');

    // Des clients ont-ils réservé une offre de ce commerce ?
    const reservationsCount = await this.reservationsRepository
      .createQueryBuilder('reservation')
      .innerJoin('reservation.offer', 'offer')
      .innerJoin('offer.shop', 'shop')
      .where('shop.id = :id', { id: shop.id })
      .getCount();

    if (reservationsCount > 0) {
      throw new ConflictException(
        'Ce commerce a des réservations : il ne peut pas être supprimé.',
      );
    }

    await this.shopsRepository.remove(shop);
  }

  // --- Méthodes privées ---

  // Charge un commerce et vérifie que l'utilisateur en est le propriétaire
  private async getOwnedShop(
    id: string,
    user: User,
    action: string,
  ): Promise<Shop> {
    const shop = await this.shopsRepository.findOne({
      where: { id },
      relations: { owner: true },
    });

    if (!shop) {
      throw new NotFoundException(`Commerce ${id} introuvable`);
    }

    if (user.role !== UserRole.ADMIN && shop.owner.id !== user.id) {
      throw new ForbiddenException(
        `Vous ne pouvez pas ${action} ce commerce`,
      );
    }

    return shop;
  }

  // Lit latitude et longitude depuis le point PostGIS
  private async getCoordinates(
    ids: string[],
  ): Promise<Map<string, { lat: number | null; lng: number | null }>> {
    const result = new Map<
      string,
      { lat: number | null; lng: number | null }
    >();

    if (ids.length === 0) {
      return result;
    }

    const rows: { id: string; lat: number | null; lng: number | null }[] =
      await this.shopsRepository.query(
        `SELECT id,
                ST_Y(location::geometry) AS lat,
                ST_X(location::geometry) AS lng
         FROM shops
         WHERE id = ANY($1)`,
        [ids],
      );

    for (const row of rows) {
      result.set(row.id, {
        lat: row.lat === null ? null : Number(row.lat),
        lng: row.lng === null ? null : Number(row.lng),
      });
    }

    return result;
  }

  private toDetail(
    shop: Shop,
    coords?: { lat: number | null; lng: number | null },
  ): ShopDetailDto {
    return {
      id: shop.id,
      name: shop.name,
      description: shop.description,
      category: shop.category,
      address: shop.address,
      imageUrl: shop.imageUrl,
      latitude: coords?.lat ?? null,
      longitude: coords?.lng ?? null,
      ownerId: shop.owner.id,
      createdAt: shop.createdAt.toISOString(),
    };
  }
}
