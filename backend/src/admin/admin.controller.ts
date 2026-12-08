import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';
import { AdminService } from './admin.service';
import { OffersService } from '../offers/offers.service';
import { ListAdminReservationsDto } from './dto/list-admin-reservations.dto';
import { ReservationsService } from '../reservations/reservations.service';
import { AdminStatsDto } from './dto/admin-stats.dto';
import { AdminUserDto, AdminUserPageDto } from './dto/admin-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService, private readonly offersService: OffersService, private readonly reservationsService: ReservationsService) {}

  @Get('dashboard')
  dashboard() { return this.adminService.getDashboard(); }

  @Get('reservations')
  listReservations(@Query() query: ListAdminReservationsDto) { return this.adminService.listReservations(query); }

  @Get('audit-logs')
  recentAuditActions() { return this.adminService.listRecentAuditActions(); }

  @Patch('offers/:id/cancel')
  async cancelOffer(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin: User) {
    const offer = await this.offersService.cancel(id, admin);
    await this.adminService.auditAction(admin, 'offer.cancelled', 'offer', id, { title: offer.title });
    return offer;
  }

  @Delete('reservations/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancelReservation(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin: User): Promise<void> {
    await this.reservationsService.remove(id, admin);
    await this.adminService.auditAction(admin, 'reservation.cancelled', 'reservation', id);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Statistiques globales de la plateforme' })
  @ApiOkResponse({ type: AdminStatsDto })
  @ApiForbiddenResponse({ description: 'Réservé aux administrateurs' })
  getStats(): Promise<AdminStatsDto> {
    return this.adminService.getStats();
  }

  @Get('users')
  @ApiOperation({ summary: 'Lister les utilisateurs (pagination et filtres)' })
  @ApiOkResponse({ type: AdminUserPageDto })
  @ApiForbiddenResponse({ description: 'Réservé aux administrateurs' })
  listUsers(@Query() query: ListUsersQueryDto): Promise<AdminUserPageDto> {
    return this.adminService.listUsers(query);
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: 'Suspendre ou réactiver un compte' })
  @ApiOkResponse({ type: AdminUserDto })
  @ApiBadRequestResponse({
    description: 'Son propre compte ou le dernier administrateur actif',
  })
  @ApiForbiddenResponse({ description: 'Réservé aux administrateurs' })
  @ApiNotFoundResponse({ description: 'Utilisateur introuvable' })
  updateUserStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() admin: User,
  ): Promise<AdminUserDto> {
    return this.adminService.updateUserStatus(id, dto.isActive, admin);
  }
}
