export type ReservationStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';

export interface Reservation {
  id: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  status: ReservationStatus;
  createdAt: string;
  client: { id: string; fullName: string };
  offer: {
    id: string;
    title: string;
    pickupStart: string;
    pickupEnd: string;
    shop: { id: string; name: string };
  };
}
