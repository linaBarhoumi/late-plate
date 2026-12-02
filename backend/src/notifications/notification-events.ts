// Noms des événements et contenu qu'ils transportent.
// Les services d'offres et de commerces émettent ces événements ;
// ils ne connaissent pas les notifications.
export const OFFER_CREATED = 'offer.created';
export const SHOP_CREATED = 'shop.created';

export interface OfferCreatedEvent {
  offerId: string;
}

export interface ShopCreatedEvent {
  shopId: string;
}