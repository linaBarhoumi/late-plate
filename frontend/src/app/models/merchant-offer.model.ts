export type MerchantOfferStatus = 'active' | 'sold_out' | 'expired' | 'cancelled';
export type MerchantOfferType = 'surprise_basket' | 'product';

/** Exact response shape returned by GET /api/offers/mine. */
export interface MerchantOffer {
  id: string;
  type: MerchantOfferType;
  title: string;
  description: string;
  price: number;
  originalPrice: number;
  quantityAvailable: number;
  pickupTime: string;
  pickupStart: string;
  pickupEnd: string;
  diet: string | null;
  imageUrl: string | null;
  status: MerchantOfferStatus;
  isAvailable: boolean;
  createdAt: string;
  shopId: string;
  shopName: string;
}
