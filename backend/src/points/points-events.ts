export const RESERVATION_COMPLETED = 'reservation.completed';
export const RESERVATION_CANCELLED = 'reservation.cancelled';
export const LOYALTY_POINTS_EARNED = 'loyalty.points-earned';

export interface ReservationPointsEvent {
  reservationId: string;
}

export interface PointsEarnedEvent {
  userId: string;
  points: number;
}
