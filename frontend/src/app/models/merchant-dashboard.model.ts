export interface MerchantDashboard {
  activeOffers: number;
  pendingReservations: number;
  confirmedReservations: number;
  completedReservations: number;
  unitsSaved: number;
  revenue: number;
}

export const EMPTY_MERCHANT_DASHBOARD: MerchantDashboard = {
  activeOffers: 0,
  pendingReservations: 0,
  confirmedReservations: 0,
  completedReservations: 0,
  unitsSaved: 0,
  revenue: 0,
};
