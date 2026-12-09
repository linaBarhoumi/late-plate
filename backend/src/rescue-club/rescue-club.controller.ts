import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { ListRescuePointsDto } from './dto/list-rescue-points.dto';
import { RescueClubService } from './rescue-club.service';

@ApiTags('Rescue Club')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CLIENT)
@ApiUnauthorizedResponse({ description: 'Token manquant, invalide ou expiré' })
@Controller('rescue-club/me')
export class RescueClubController {
  constructor(private readonly rescueClubService: RescueClubService) {}

  @Get()
  @ApiOperation({ summary: 'Mon solde et mes statistiques Rescue Club' })
  getSummary(@CurrentUser() user: User) {
    return this.rescueClubService.getSummary(user);
  }

  @Get('ledger')
  @ApiOperation({ summary: 'Mon historique paginé de points Rescue Club' })
  getLedger(@CurrentUser() user: User, @Query() dto: ListRescuePointsDto) {
    return this.rescueClubService.getLedger(user, dto);
  }
}
