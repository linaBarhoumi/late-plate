import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  ParseUUIDPipe,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiNoContentResponse,
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiConflictResponse,
  ApiParam,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';

import { Throttle } from '@nestjs/throttler';

import { ReservationsService } from './reservations.service';

import { CreateReservationDto } from './dto/create-reservation.dto';
import { UpdateReservationStatusDto } from './dto/update-reservation-status.dto';
import { ValidatePickupQrCodeDto } from './dto/validate-pickup-qr-code.dto';
import { PickupQrCodeResponseDto } from './dto/pickup-qr-code-response.dto';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';

@ApiTags('Reservations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reservations')
export class ReservationsController {
  constructor(
    private readonly reservationsService: ReservationsService,
  ) {}

  // 1. Créer une réservation
  @Post()
  @Roles(UserRole.CLIENT)
  @ApiOperation({ summary: 'Créer une réservation' })
  @ApiCreatedResponse({
    description: 'Réservation créée avec succès',
  })
  @ApiBadRequestResponse({
    description: 'Stock insuffisant ou offre indisponible',
  })
  @ApiForbiddenResponse()
  @ApiNotFoundResponse()
  async create(
    @Body() dto: CreateReservationDto,
    @CurrentUser() user: User,
  ) {
    return this.reservationsService.create(dto, user);
  }

  // 2. Consulter les réservations accessibles à l'utilisateur
  @Get()
  @Roles(
    UserRole.CLIENT,
    UserRole.MERCHANT,
    UserRole.ADMIN,
  )
  @ApiOperation({
    summary: 'Lister les réservations accessibles à l’utilisateur',
  })
  @ApiOkResponse()
  async findAll(
    @CurrentUser() user: User,
  ) {
    return this.reservationsService.findAll(user);
  }

  // Le QR est consultable uniquement par le client propriétaire.
  @Get(':id/qrcode')
  @Roles(UserRole.CLIENT)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Obtenir le QR code de retrait de sa réservation',
  })
  @ApiParam({ name: 'id', description: 'Identifiant de la réservation' })
  @ApiOkResponse({ type: PickupQrCodeResponseDto })
  @ApiBadRequestResponse({ description: 'La réservation est en livraison' })
  @ApiForbiddenResponse({ description: 'La réservation appartient à un autre client' })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Le retrait est annulé ou déjà terminé' })
  async getPickupQrCode(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.reservationsService.getPickupQrCode(id, user);
  }

  // Le jeton du QR, et non l'identifiant de réservation, sert de preuve.
  @Post('validate-qrcode')
  @Roles(UserRole.MERCHANT)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Valider le retrait avec le QR code du client',
    description: 'Le jeton est consommé par la transition atomique vers COMPLETED.',
  })
  @ApiOkResponse({ description: 'Retrait validé, réservation terminée' })
  @ApiBadRequestResponse({ description: 'Jeton invalide ou réservation en livraison' })
  @ApiForbiddenResponse({ description: 'Seul un commerçant peut valider le retrait' })
  @ApiNotFoundResponse({ description: 'QR inconnu ou appartenant à une autre boutique' })
  @ApiConflictResponse({ description: 'Réservation non confirmée ou QR déjà utilisé' })
  @ApiTooManyRequestsResponse({ description: 'Trop de requêtes' })
  async validatePickupQrCode(
    @Body() dto: ValidatePickupQrCodeDto,
    @CurrentUser() user: User,
  ) {
    return this.reservationsService.validatePickupQrCode(dto, user);
  }

  // 3. Consulter une réservation précise
  @Get(':id')
  @Roles(
    UserRole.CLIENT,
    UserRole.MERCHANT,
    UserRole.ADMIN,
  )
  @ApiOperation({ summary: 'Détail d’une réservation' })
  @ApiOkResponse()
  @ApiNotFoundResponse()
  @ApiForbiddenResponse()
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.reservationsService.findOne(id, user);
  }

  // 4. Modifier le statut
  @Patch(':id/status')
  @Roles(UserRole.MERCHANT, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Modifier le statut d’une réservation',
  })
  @ApiOkResponse()
  @ApiBadRequestResponse()
  @ApiConflictResponse()
  @ApiForbiddenResponse()
  @ApiNotFoundResponse()
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReservationStatusDto,
    @CurrentUser() user: User,
  ) {
    return this.reservationsService.updateStatus(
      id,
      dto,
      user,
    );
  }

  // 5. Annuler une réservation
  @Delete(':id')
  @Roles(UserRole.CLIENT, UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Annuler une réservation',
  })
  @ApiNoContentResponse({
    description: 'Réservation annulée',
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @ApiNotFoundResponse()
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<void> {
    return this.reservationsService.remove(id, user);
  }
}
