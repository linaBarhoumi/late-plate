import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ListingDto } from '../listings/listing.dto';
import { Listing } from '../listings/listing.interface';
import { User } from '../users/user.entity';
import { AddFavoriteDto } from './add-favorite.dto';
import { FavoritesService } from './favorites.service';

@ApiTags('Favorites')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiUnauthorizedResponse({ description: 'Token manquant, invalide ou expiré' })
@Controller('favorites')
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  @Post()
  @ApiOperation({ summary: 'Ajouter une offre aux favoris (sans erreur si elle y est déjà)' })
  @ApiCreatedResponse({ description: 'Offre en favori' })
  @ApiBadRequestResponse({ description: 'offerId invalide' })
  @ApiNotFoundResponse({ description: 'Offre introuvable' })
  async add(
    @Body() dto: AddFavoriteDto,
    @CurrentUser() user: User,
  ): Promise<{ offerId: string }> {
    await this.favoritesService.add(user, dto.offerId);
    return { offerId: dto.offerId };
  }

  @Get()
  @ApiOperation({ summary: 'Mes offres favorites' })
  @ApiOkResponse({ type: [ListingDto] })
  async findAll(@CurrentUser() user: User): Promise<Listing[]> {
    return this.favoritesService.findAll(user);
  }

  @Delete(':offerId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Retirer une offre des favoris' })
  @ApiNoContentResponse({ description: 'Favori retiré (ou déjà absent)' })
  @ApiBadRequestResponse({ description: 'offerId invalide' })
  async remove(
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @CurrentUser() user: User,
  ): Promise<void> {
    await this.favoritesService.remove(user, offerId);
  }
}