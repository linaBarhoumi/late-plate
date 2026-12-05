import { Injectable } from '@nestjs/common';
import { FavoritesService } from '../favorites/favorites.service';
import { ListingsService } from '../listings/listings.service';
import { User } from '../users/user.entity';
import { ReservationsService } from '../reservations/reservations.service';
import { ShopsService } from '../shops/shops.service';
import { IntentResult } from './chatbot-intent.service';

@Injectable()
export class ChatbotContextService {
  constructor(
    private readonly listings: ListingsService,
    private readonly favorites: FavoritesService,
    private readonly shops: ShopsService,
    private readonly reservations: ReservationsService,
  ) {}

  async retrieve(intent: IntentResult, user: User): Promise<string> {
    try {
      switch (intent.intent) {
        case 'SEARCH_OFFERS': {
          const listings = await this.listings.findAll(undefined, undefined, {
            maxPrice: intent.maxPrice,
            sort: intent.sort,
          });
          return this.serialize(listings.slice(0, 8).map((item) => ({
            offer: item.title, shop: item.shopName, category: item.shopCategory,
            priceTnd: item.price, availableQuantity: item.quantityAvailable,
            pickup: item.pickupTime,
          })));
        }
        case 'SEARCH_SHOPS': {
          const shops = await this.shops.findRecent();
          return this.serialize(shops.map(({ name, category }) => ({ name, category })));
        }
        case 'LIST_FAVORITES': {
          const favorites = await this.favorites.findAll(user);
          return this.serialize(favorites.slice(0, 8).map((item) => ({
            offer: item.title, shop: item.shopName, category: item.shopCategory,
            priceTnd: item.price, available: item.isAvailable,
          })));
        }
        case 'LIST_RESERVATIONS': {
          const reservations = await this.reservations.findAll(user);
          return this.serialize(reservations.slice(0, 8).map((item: any) => ({
            offer: item.offer?.title,
            shop: item.offer?.shop?.name,
            status: item.status,
            quantity: item.quantity,
            totalPriceTnd: item.totalPrice,
            createdAt: item.createdAt,
          })));
        }
        default:
          return 'Aucune donnée métier dynamique nécessaire pour cette question.';
      }
    } catch {
      return 'Les données demandées sont temporairement indisponibles ou non accessibles pour ce rôle.';
    }
  }

  private serialize(value: unknown): string {
    return JSON.stringify(value, (_key, item) =>
      typeof item === 'string' ? this.sanitize(item) : item,
    );
  }

  private sanitize(value: string): string {
    return value.slice(0, 200)
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[e-mail masqué]')
      .replace(/\b(?:\+?\d[\d\s().-]{7,}\d)\b/g, '[numéro masqué]')
      .replace(/\b(?:gsk_[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{12,}|AKIA[A-Z0-9]{12,})\b/gi, '[secret masqué]')
      .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[jeton masqué]');
  }
}
