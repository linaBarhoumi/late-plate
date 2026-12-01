export type ReservationStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
export type FulfillmentType = 'pickup' | 'delivery';
export type PaymentMethod = 'cash' | 'card';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type DeliveryStatus = 'requested' | 'assigned' | 'picked_up' | 'delivered' | 'cancelled';

export interface ReservationPayment {
  method: PaymentMethod;
  status: PaymentStatus;
  amount: number;
  paidAt: string | null;
}

export interface ReservationDelivery {
  status: DeliveryStatus;
  address: string;
  fee: number;
}

export interface Reservation {
  id: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  status: ReservationStatus;
  fulfillmentType: FulfillmentType;
  createdAt: string;
  payment: ReservationPayment | null;
  delivery: ReservationDelivery | null;
  client: { id: string; fullName: string };
  offer: {
    id: string;
    title: string;
    pickupStart: string;
    pickupEnd: string;
    shop: { id: string; name: string };
  };
}
