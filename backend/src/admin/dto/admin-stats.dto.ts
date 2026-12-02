import { ApiProperty } from '@nestjs/swagger';

export class AdminStatsDto {
  @ApiProperty({
    description: 'Nombre de comptes par rôle',
    type: 'object',
    additionalProperties: { type: 'number' },
    example: { client: 12, merchant: 3, courier: 2, admin: 1 },
  })
  usersByRole: Record<string, number>;

  @ApiProperty({ description: 'Nombre de comptes suspendus' })
  suspendedUsers: number;

  @ApiProperty({ description: 'Nombre de commerces' })
  shops: number;

  @ApiProperty({
    description: 'Nombre d’offres par statut',
    type: 'object',
    additionalProperties: { type: 'number' },
  })
  offersByStatus: Record<string, number>;

  @ApiProperty({
    description: 'Nombre de réservations par statut',
    type: 'object',
    additionalProperties: { type: 'number' },
  })
  reservationsByStatus: Record<string, number>;

  @ApiProperty({
    description: 'Chiffre d’affaires des paniers des réservations terminées (sans frais de livraison)',
  })
  revenue: number;
}