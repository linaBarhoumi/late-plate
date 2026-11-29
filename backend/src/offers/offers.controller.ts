
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  ParseUUIDPipe,
  ParseEnumPipe,
  Query,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
}from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiParam,
  ApiQuery,
  ApiNoContentResponse,
} from '@nestjs/swagger';


import { OfferDetailDto } from './offer-detail.dto';
import { OffersService } from './offers.service';
import { CreateOfferDto } from './create-offer.dto';
import { UpdateOfferDto } from './update-offer.dto';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';
import { MerchantOfferDto } from './merchant-offer.dto';
import { OfferStatus } from './offer-status.enum';
@ApiTags('Offers')
@Controller('offers')
export class OffersController {
  constructor(
    private readonly offersService: OffersService,
  ) {}
    // 0. GET : Offres de mes commerces (marchand connecté)
  @Get('mine')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Toutes les offres de mes commerces (tous statuts)',
  })
  @ApiQuery({ name: 'status', required: false, enum: OfferStatus })
  @ApiOkResponse({ type: MerchantOfferDto, isArray: true })
  @ApiUnauthorizedResponse({ description: 'Token manquant ou invalide' })
  @ApiForbiddenResponse({ description: 'Rôle non autorisé' })
  async findMine(
    @CurrentUser() user: User,
    @Query('status', new ParseEnumPipe(OfferStatus, { optional: true }))
    status?: OfferStatus,
  ): Promise<MerchantOfferDto[]> {
    return this.offersService.findMine(user, status);
  }

  // 1. GET : Récupérer les détails d'une offre
  @Get(':id')
  @ApiOperation({
    summary: 'Détail d’une offre (avec son commerce)',
  })
  @ApiParam({
    name: 'id',
    description: 'ID de l’offre',
    type: String,
  })
  @ApiOkResponse({ type: OfferDetailDto })
  @ApiNotFoundResponse({
    description: 'Offre introuvable',
  })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OfferDetailDto> {
    return this.offersService.findOne(id);
  }

  // 2. POST : Créer une nouvelle offre
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Créer une offre dans un de ses commerces',
  })
  @ApiCreatedResponse({ type: OfferDetailDto })
  @ApiBadRequestResponse({
    description: 'Données invalides',
  })
  @ApiUnauthorizedResponse({
    description: 'Token manquant ou invalide',
  })
  @ApiForbiddenResponse({
    description: 'Rôle non autorisé ou commerce qui n’appartient pas à l’utilisateur',
  })
  async create(
    @Body() dto: CreateOfferDto,
    @CurrentUser() user: User,
  ): Promise<OfferDetailDto> {
    return this.offersService.create(dto, user);
  }

  // 3. PATCH : Modifier une offre
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Modifier une offre',
  })
  @ApiParam({
    name: 'id',
    description: 'ID de l’offre à modifier',
    type: String,
  })
  @ApiOkResponse({
    description: 'Offre modifiée avec succès',
    type: OfferDetailDto,
  })
  @ApiBadRequestResponse({
    description: 'Données invalides',
  })
  @ApiUnauthorizedResponse({
    description: 'Token manquant ou invalide',
  })
  @ApiForbiddenResponse({
    description: 'Vous ne possédez pas cette offre',
  })
  @ApiNotFoundResponse({
    description: 'Offre introuvable',
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOfferDto,
    @CurrentUser() user: User,
  ): Promise<OfferDetailDto> {
    return this.offersService.update(id, dto, user);
  }

  // 4. DELETE : Supprimer une offre
  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Supprimer une offre',
  })
  @ApiParam({
    name: 'id',
    description: 'ID de l’offre à supprimer',
    type: String,
  })
  @ApiNoContentResponse({
    description: 'Offre supprimée avec succès',
  })
  @ApiUnauthorizedResponse({
    description: 'Token manquant ou invalide',
  })
  @ApiForbiddenResponse({
    description: 'Vous ne possédez pas cette offre',
  })
  @ApiNotFoundResponse({
    description: 'Offre introuvable',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<void> {
    return this.offersService.remove(id, user);
  }
    @Patch(':id/cancel')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT, UserRole.ADMIN)
  @ApiOperation({ summary: 'Annuler une offre (et ses réservations en cours)' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<OfferDetailDto> {
    return this.offersService.cancel(id, user);
  }
}
