import { ApiProperty } from '@nestjs/swagger';
import { OfferStatus } from './offer-status.enum';

export class ShopSummaryDto {
  @ApiProperty({ example: '1b6c2f0e-...' })
  id: string;

  @ApiProperty({ example: 'Boulangerie El Medina' })
  name: string;

  @ApiProperty({ nullable: true, type: String })
  description: string | null;

  @ApiProperty({ nullable: true, type: String, example: 'bakery' })
  category: string | null;

  @ApiProperty({ example: 'Rue de la Kasbah, Tunis' })
  address: string;

  @ApiProperty({ nullable: true, type: String })
  imageUrl: string | null;

  @ApiProperty({ nullable: true, type: Number, example: 36.7986 })
  latitude: number | null;

  @ApiProperty({ nullable: true, type: Number, example: 10.1658 })
  longitude: number | null;
}

export class OfferDetailDto {
  @ApiProperty({ example: '62ff2ccd-2db9-4f53-939d-6455e61adcfc' })
  id: string;

  @ApiProperty({ example: 'surprise_basket', enum: ['surprise_basket', 'product'] })
  type: string;

  @ApiProperty({ example: 'Panier surprise boulangerie' })
  title: string;

  @ApiProperty({ example: 'Pains et viennoiseries de la journée' })
  description: string;

  @ApiProperty({ description: 'Prix anti-gaspi en TND', example: 3 })
  price: number;

  @ApiProperty({ description: 'Prix normal en TND', example: 9 })
  originalPrice: number;

  @ApiProperty({ example: 5 })
  quantityAvailable: number;

  @ApiProperty({ example: 'Aujourd’hui 18:00 - 19:00' })
  pickupTime: string;

  @ApiProperty({ description: 'ISO 8601', example: '2026-11-23T17:00:00.000Z' })
  pickupStart: string;

  @ApiProperty({ description: 'ISO 8601', example: '2026-11-23T18:00:00.000Z' })
  pickupEnd: string;

  @ApiProperty({ nullable: true, type: String, example: 'vegetarian' })
  diet: string | null;

  @ApiProperty({ nullable: true, type: String })
  imageUrl: string | null;

  @ApiProperty({ enum: OfferStatus, example: OfferStatus.ACTIVE })
  status: OfferStatus;

  @ApiProperty({
    description: 'Whether the offer can currently be reserved',
    example: true,
  })
  isAvailable: boolean;

  @ApiProperty({ description: 'ISO 8601', example: '2026-11-23T08:00:00.000Z' })
  createdAt: string;

  @ApiProperty({ type: ShopSummaryDto })
  shop: ShopSummaryDto;
}
