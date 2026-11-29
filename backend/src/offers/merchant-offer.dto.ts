import { ApiProperty } from '@nestjs/swagger';
import { OfferStatus } from './offer-status.enum';
import { OfferType } from './offer-type.enum';

export class MerchantOfferDto {
  @ApiProperty() id: string;
  @ApiProperty({ enum: OfferType }) type: OfferType;
  @ApiProperty() title: string;
  @ApiProperty() description: string;
  @ApiProperty() price: number;
  @ApiProperty() originalPrice: number;
  @ApiProperty() quantityAvailable: number;
  @ApiProperty() pickupTime: string;
  @ApiProperty() pickupStart: string;
  @ApiProperty() pickupEnd: string;
  @ApiProperty({ type: String, nullable: true }) diet: string | null;
  @ApiProperty({ type: String, nullable: true }) imageUrl: string | null;
  @ApiProperty({ enum: OfferStatus }) status: OfferStatus;
  @ApiProperty() isAvailable: boolean;
  @ApiProperty() createdAt: string;
  @ApiProperty() shopId: string;
  @ApiProperty() shopName: string;
}