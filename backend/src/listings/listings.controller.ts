import {
  BadRequestException,
  Controller,
  Get,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ListingDto } from './listing.dto';
import { Listing } from './listing.interface';
import { ListingsService } from './listings.service';
import { ListingFiltersDto, ListingSort } from './listing-filters.dto';
import { OfferType } from '../offers/offer-type.enum';

@ApiTags('Listings')
@Controller('listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Get('flash-deals')
  @ApiOperation({ summary: 'Available discounted offers closing within 24 hours' })
  @ApiOkResponse({ type: [ListingDto] })
  async findFlashDeals(): Promise<Listing[]> {
    return this.listingsService.findFlashDeals();
  }

  @Get()
  @ApiOperation({ summary: 'Liste des offres disponibles' })
  @ApiQuery({ name: 'lat', required: false, description: 'Latitude du client', example: 36.8065 })
  @ApiQuery({ name: 'lng', required: false, description: 'Longitude du client', example: 10.1815 })
  @ApiQuery({ name: 'category', required: false, description: 'Catégorie du commerce', example: 'bakery' })
  @ApiQuery({ name: 'diet', required: false, description: 'Régime alimentaire', example: 'vegetarian' })
  @ApiQuery({ name: 'type', required: false, enum: OfferType })
  @ApiQuery({ name: 'maxPrice', required: false, type: Number, description: 'Prix maximum en TND', example: 5 })
  @ApiQuery({ name: 'search', required: false, description: 'Recherche dans le titre, la description et le commerce', example: 'pain' })
  @ApiQuery({ name: 'sort', required: false, enum: ListingSort })
  @ApiOkResponse({ type: [ListingDto] })
  async findAll(
    @Query('lat') rawLat?: unknown,
    @Query('lng') rawLng?: unknown,
    @Query() filters: ListingFiltersDto = {},
  ): Promise<Listing[]> {
    const [lat, lng] = this.parseCoordinates(rawLat, rawLng);
    return this.listingsService.findAll(lat, lng, filters);
  }

  private parseCoordinates(
    rawLat?: unknown,
    rawLng?: unknown,
  ): [number | undefined, number | undefined] {
    if (rawLat === undefined && rawLng === undefined) {
      return [undefined, undefined];
    }

    if (rawLat === undefined || rawLng === undefined) {
      throw new BadRequestException('lat and lng must be provided together');
    }

    const lat = this.parseCoordinate(rawLat, 'lat', -90, 90);
    const lng = this.parseCoordinate(rawLng, 'lng', -180, 180);
    return [lat, lng];
  }

  private parseCoordinate(
    rawValue: unknown,
    name: 'lat' | 'lng',
    min: number,
    max: number,
  ): number {
    if (typeof rawValue !== 'string') {
      throw new BadRequestException(`${name} must be a finite number`);
    }

    const value = rawValue.trim();
    const decimalNumber = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

    if (!value || !decimalNumber.test(value)) {
      throw new BadRequestException(`${name} must be a finite number`);
    }

    const coordinate = Number(value);
    if (!Number.isFinite(coordinate)) {
      throw new BadRequestException(`${name} must be a finite number`);
    }
    if (coordinate < min || coordinate > max) {
      throw new BadRequestException(`${name} must be between ${min} and ${max}`);
    }

    return coordinate;
  }
}
