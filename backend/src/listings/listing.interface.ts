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
  imageUrl: string | null;
  type: string;
  quantityAvailable: number;
    distanceKm: number | null;
}