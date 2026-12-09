import { ApiProperty } from '@nestjs/swagger';
import { Listing } from './listing.interface';
import { OfferStatus } from '../offers/offer-status.enum';

export class ListingDto implements Listing {
  @ApiProperty({ example: '62ff2ccd-2db9-4f53-939d-6455e61adcfc' })
  id: string;

  @ApiProperty({ example: 'Panier surprise boulangerie' })
  title: string;

  @ApiProperty({ example: 'Pains et viennoiseries de la journée' })
  description: string;

  @ApiProperty({ description: 'Prix anti-gaspi en TND', example: 3 })
  price: number;

  @ApiProperty({ description: 'Prix normal en TND', example: 9 })
  originalPrice: number;

  @ApiProperty({ example: 'Aujourd’hui 18:00 - 19:00' })
  pickupTime: string;

  @ApiProperty({
    description: 'End of the offer pickup window and reservation availability',
    example: '2026-12-04T19:00:00.000Z',
    format: 'date-time',
  })
  pickupEnd: string;

  @ApiProperty({ example: 'Boulangerie El Medina, Rue de la Kasbah, Tunis' })
  location: string;
    @ApiProperty({ example: 'Boulangerie El Medina' })
  shopName: string;

  @ApiProperty({ description: 'Logo du commerce', nullable: true, type: String })
  shopLogoUrl: string | null;
    @ApiProperty({
    description: 'Catégorie du commerce (bakery, restaurant, supermarket...)',
    example: 'bakery',
    nullable: true,
    type: String,
  })
  shopCategory: string | null;

  @ApiProperty({ description: 'Photo de l’offre', nullable: true, type: String })
  imageUrl: string | null;

  @ApiProperty({ example: 'surprise_basket', enum: ['surprise_basket', 'product'] })
  type: string;

  @ApiProperty({ nullable: true })
  diet: string | null;

  @ApiProperty({ description: 'Paniers encore disponibles', example: 5 })
  quantityAvailable: number;
    @ApiProperty({
    description: 'Distance en km entre le client et le commerce (null si la position n’est pas envoyée)',
    example: 1.2,
    nullable: true,
    type: Number,
  })
  distanceKm: number | null;

  @ApiProperty({ enum: OfferStatus })
  status: OfferStatus;

  @ApiProperty({ description: 'Whether the offer can currently be reserved' })
  isAvailable: boolean;
}
