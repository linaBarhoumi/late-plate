import { Controller, Get } from '@nestjs/common';
import { ListingsService } from './listings.service';
import { Listing } from './listing.interface';

@Controller('listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Get()
  async findAll(): Promise<Listing[]> {
  return this.listingsService.findAll();
}
}