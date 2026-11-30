import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';
import { DeliveryDto } from './delivery.dto';
import { DeliveriesService } from './deliveries.service';

@ApiTags('Deliveries')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.COURIER)
@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly deliveriesService: DeliveriesService) {}

  @Get('available')
  @ApiOperation({ summary: 'Livraisons disponibles à prendre' })
  @ApiOkResponse({ type: DeliveryDto, isArray: true })
  @ApiUnauthorizedResponse({ description: 'Token manquant ou invalide' })
  @ApiForbiddenResponse({ description: 'Réservé aux livreurs' })
  findAvailable(): Promise<DeliveryDto[]> {
    return this.deliveriesService.findAvailable();
  }

  @Get('mine')
  @ApiOperation({ summary: 'Mes livraisons' })
  @ApiOkResponse({ type: DeliveryDto, isArray: true })
  @ApiUnauthorizedResponse({ description: 'Token manquant ou invalide' })
  @ApiForbiddenResponse({ description: 'Réservé aux livreurs' })
  findMine(@CurrentUser() user: User): Promise<DeliveryDto[]> {
    return this.deliveriesService.findMine(user);
  }

  @Patch(':id/accept')
  @ApiOperation({ summary: 'Prendre une livraison' })
  @ApiOkResponse({ type: DeliveryDto })
  @ApiNotFoundResponse({ description: 'Livraison introuvable' })
  @ApiConflictResponse({
    description: 'Livraison déjà prise ou non disponible',
  })
  accept(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<DeliveryDto> {
    return this.deliveriesService.accept(id, user);
  }

  @Patch(':id/pickup')
  @ApiOperation({ summary: 'Panier récupéré chez le commerçant' })
  @ApiOkResponse({ type: DeliveryDto })
  @ApiNotFoundResponse({ description: 'Livraison introuvable' })
  @ApiForbiddenResponse({
    description: 'Livraison attribuée à un autre livreur',
  })
  @ApiConflictResponse({ description: 'Statut incompatible' })
  pickup(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<DeliveryDto> {
    return this.deliveriesService.pickup(id, user);
  }

  @Patch(':id/deliver')
  @ApiOperation({ summary: 'Panier remis au client' })
  @ApiOkResponse({ type: DeliveryDto })
  @ApiNotFoundResponse({ description: 'Livraison introuvable' })
  @ApiForbiddenResponse({
    description: 'Livraison attribuée à un autre livreur',
  })
  @ApiConflictResponse({ description: 'Statut incompatible' })
  deliver(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<DeliveryDto> {
    return this.deliveriesService.deliver(id, user);
  }
}