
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
} from '@nestjs/swagger';

import { ReservationsService } from './reservations.service';

import { CreateReservationDto } from './dto/create-reservation.dto';
import { UpdateReservationStatusDto } from './dto/update-reservation-status.dto';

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
