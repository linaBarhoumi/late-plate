import { Injectable } from '@nestjs/common';
import { ListingSort } from '../listings/listing-filters.dto';

export type ChatbotIntent =
  | 'SEARCH_OFFERS'
  | 'SEARCH_SHOPS'
  | 'LIST_FAVORITES'
  | 'LIST_RESERVATIONS'
  | 'DOCUMENTATION'
  | 'UNRELATED';

export interface IntentResult {
  intent: ChatbotIntent;
  maxPrice?: number;
  sort?: ListingSort;
}

@Injectable()
export class ChatbotIntentService {
  classify(question: string): IntentResult {
    const text = this.normalize(question);
    if (/\b(reservation|reservations)\b/.test(text) &&
      /\b(mes|mon|ma|my|mine|statut|status|numero|id)\b/.test(text)) {
      return { intent: 'LIST_RESERVATIONS' };
    }
    if (/\b(favori|favoris|favorite|favorites|like|likes)\b/.test(text)) {
      return { intent: 'LIST_FAVORITES' };
    }
    if (/\b(shop|shops|commerce|commerces|boutique|boutiques|magasin|magasins)\b/.test(text)) {
      return { intent: 'SEARCH_SHOPS' };
    }
    if (/\b(offre|offres|panier|paniers|deal|deals|prix|pas cher|moins cher)\b/.test(text)) {
      const budget = text.match(/(?:moins de|maximum|max|budget de|a|under|below)\s*(\d+(?:[.,]\d+)?)/);
      const maxPrice = budget ? Number(budget[1].replace(',', '.')) : undefined;
      return {
        intent: 'SEARCH_OFFERS',
        ...(maxPrice !== undefined && Number.isFinite(maxPrice) ? { maxPrice } : {}),
        ...(/\b(moins cher|moins chers|moins chere|moins cheres|cheap|cheapest)\b/.test(text)
          ? { sort: ListingSort.PRICE_ASC }
          : {}),
      };
    }
    if (/\b(late plate|application|appli|reservation|reservations|reserver|annuler|annulation|compte|profil|qr|livraison|notification|paiement|annulation|regle|fonctionne|fonctionnalite)\b/.test(text)) {
      return { intent: 'DOCUMENTATION' };
    }
    return { intent: 'UNRELATED' };
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^\p{L}\p{N}.,]+/gu, ' ').trim();
  }
}
