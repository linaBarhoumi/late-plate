import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { OfferDetailDto } from './offer-detail.dto';
import { OffersService } from './offers.service';

@ApiTags('Offers')
@Controller('offers')
export class OffersController {
  constructor(private readonly offersService: OffersService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Détail d’une offre (avec son commerce)' })
  @ApiOkResponse({ type: OfferDetailDto })
  @ApiNotFoundResponse({ description: 'Offre introuvable' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OfferDetailDto> {
    return this.offersService.findOne(id);
  }
}