export type DeliveryStatus = 'requested' | 'assigned' | 'picked_up' | 'delivered' | 'cancelled';
export type DeliveryPaymentMethod = 'cash' | 'card';

export interface Delivery {
  id: string;
  status: DeliveryStatus;
  deliveryAddress: string;
  deliveryFee: number;
  reservationId: string;
  quantity: number;
  offerTitle: string;
  pickupStart: string;
  pickupEnd: string;
  shopId: string;
  shopName: string;
  shopAddress: string;
  paymentMethod: DeliveryPaymentMethod | null;
  amountToCollect: number | null;
  clientName: string | null;
  clientPhone: string | null;
  createdAt: string;
  pickedUpAt: string | null;
  deliveredAt: string | null;
}
