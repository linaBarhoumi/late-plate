import { Controller, Get, ParseFloatPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ListingDto } from './listing.dto';
import { Listing } from './listing.interface';
import { ListingsService } from './listings.service';

@ApiTags('Listings')
@Controller('listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Get()
  @ApiOperation({ summary: 'Liste des offres disponibles' })
  @ApiQuery({ name: 'lat', required: false, description: 'Latitude du client', example: 36.8065 })
  @ApiQuery({ name: 'lng', required: false, description: 'Longitude du client', example: 10.1815 })
  @ApiOkResponse({ type: [ListingDto] })
  async findAll(
    @Query('lat', new ParseFloatPipe({ optional: true })) lat?: number,
    @Query('lng', new ParseFloatPipe({ optional: true })) lng?: number,
  ): Promise<Listing[]> {
    return this.listingsService.findAll(lat, lng);
  }
}