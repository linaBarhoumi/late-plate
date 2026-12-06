export interface Listing {
  id: string;
  title: string;
  description: string;
  price: number;
  originalPrice: number;
  pickupTime: string;
  pickupEnd?: string;
  location: string;
  shopName?: string | null;
  shopCategory?: string | null;
  shopLogoUrl?: string | null;
  imageUrl?: string | null;
  type?: string | null;
  quantityAvailable?: number | null;
  distanceKm?: number | null;
  status?: 'active' | 'sold_out' | 'expired' | 'cancelled';
  isAvailable?: boolean;
}
