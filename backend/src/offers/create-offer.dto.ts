import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional,
  IsString, IsUUID, IsUrl, MaxLength, Min,
} from 'class-validator';
import { OfferType } from './offer-type.enum';

export class CreateOfferDto {
  @ApiProperty({ description: 'Identifiant du commerce' })
  @IsUUID()
  shopId: string;

  @ApiProperty({ enum: OfferType, example: OfferType.SURPRISE_BASKET })
  @IsEnum(OfferType)
  type: OfferType;

  @ApiProperty({ example: 'Panier surprise du soir' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title: string;

  @ApiPropertyOptional({ example: 'Pains et viennoiseries du jour' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ description: 'Prix anti-gaspi en TND', example: 4.5 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.01)
  discountedPrice: number;

  @ApiProperty({ description: 'Prix normal en TND', example: 12 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  originalPrice: number;

  @ApiProperty({ description: 'Nombre de paniers disponibles', example: 5 })
  @IsInt()
  @Min(1)
  quantityAvailable: number;

  @ApiProperty({ description: 'ISO 8601', example: '2026-11-25T18:00:00.000Z' })
  @IsDateString()
  pickupStart: string;

  @ApiProperty({ description: 'ISO 8601', example: '2026-11-25T19:00:00.000Z' })
  @IsDateString()
  pickupEnd: string;

  @ApiPropertyOptional({ example: 'vegetarian' })
  @IsOptional()
  @IsString()
  diet?: string;

  @ApiPropertyOptional({ example: 'https://example.com/photo.jpg' })
  @IsOptional()
  @IsUrl()
  imageUrl?: string;
}