export interface OfferDetail {
  id: string;
  type: string;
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
  status: string;
  isAvailable: boolean;
  createdAt: string;
  shop: {
    id: string;
    name: string;
    description: string | null;
    category: string | null;
    address: string;
    imageUrl: string | null;
    latitude: number | null;
    longitude: number | null;
  };
}
