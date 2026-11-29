import { OfferStatus } from '../offers/offer-status.enum';

export interface Listing {
  id: string;
  title: string;
  description: string;
  price: number;
  originalPrice: number;
  pickupTime: string;
  location: string;
  shopName: string;
  shopLogoUrl: string | null;
  shopCategory: string | null;
  imageUrl: string | null;
  type: string;
  quantityAvailable: number;
    distanceKm: number | null;
  status: OfferStatus;
  isAvailable: boolean;
}
