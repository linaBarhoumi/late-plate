import {
  PartialType,
  OmitType,
  ApiPropertyOptional,
} from '@nestjs/swagger';

import { CreateOfferDto } from './create-offer.dto';

import {
  IsNumber,
  IsOptional,
  IsPositive,
  IsInt,
  IsDateString,
  IsString,
  MinLength,
} from 'class-validator';

export class UpdateOfferDto extends PartialType(
  OmitType(CreateOfferDto, ['shopId'] as const),
) {
  @ApiPropertyOptional({ description: 'Titre de l’offre' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  title?: string;

  @ApiPropertyOptional({ description: 'Prix anti-gaspi en TND' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  discountedPrice?: number;

  @ApiPropertyOptional({ description: 'Prix original en TND' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  originalPrice?: number;

  @ApiPropertyOptional({
    description:
      'Capacité totale cible; la réponse conserve la quantité restante après réservations',
  })
  @IsOptional()
  @IsInt()
  @IsPositive()
  quantityAvailable?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  pickupStart?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  pickupEnd?: string;
}
