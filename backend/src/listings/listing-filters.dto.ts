import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsDateString,
  MaxLength,
  Min,
} from 'class-validator';
import { OfferType } from '../offers/offer-type.enum';

export enum ListingSort {
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
}

export class ListingFiltersDto {
  /** Optional lower creation bound, also used by the chatbot's Tunisian day filter. */
  @ApiPropertyOptional({ description: 'Date minimale de création (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  createdAfter?: Date | string;

  @ApiPropertyOptional({ description: 'Date maximale de création exclue (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  createdBefore?: Date | string;

  @ApiPropertyOptional({ example: 'bakery', description: 'Catégorie du commerce' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;

  @ApiPropertyOptional({ example: 'vegetarian' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  diet?: string;

  @ApiPropertyOptional({ enum: OfferType })
  @IsOptional()
  @IsEnum(OfferType)
  type?: OfferType;

  @ApiPropertyOptional({ example: 5, description: 'Prix anti-gaspi maximum en TND' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ example: 'pain', description: 'Recherche dans le titre, la description et le nom du commerce' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: ListingSort })
  @IsOptional()
  @IsEnum(ListingSort)
  sort?: ListingSort;
}
