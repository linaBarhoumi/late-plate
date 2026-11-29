import { ApiProperty } from '@nestjs/swagger';

export class MerchantDashboardDto {
  @ApiProperty({ description: 'Offres actuellement en vente' })
  activeOffers: number;

  @ApiProperty({ description: 'Réservations en attente de confirmation' })
  pendingReservations: number;

  @ApiProperty({ description: 'Réservations confirmées, à préparer' })
  confirmedReservations: number;

  @ApiProperty({ description: 'Réservations retirées par les clients' })
  completedReservations: number;

  @ApiProperty({ description: 'Paniers retirés = repas sauvés du gaspillage' })
  unitsSaved: number;

  @ApiProperty({ description: 'Chiffre d’affaires des réservations retirées (TND)' })
  revenue: number;
}