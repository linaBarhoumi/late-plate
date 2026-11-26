export interface Shop {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  address: string;
  imageUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  ownerId: string;
  createdAt: string;
}
