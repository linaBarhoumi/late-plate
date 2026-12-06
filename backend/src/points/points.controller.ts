import { Controller, Get, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { PointsService } from './points.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';

@ApiTags('Points')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CLIENT)
@Controller('points')
export class PointsController {
  constructor(private readonly points: PointsService) {}

  @Get('me')
  getMine(@CurrentUser() user: User) {
    return this.points.getMine(user.id);
  }

  @Get('estimate')
  async estimate(
    @CurrentUser() user: User,
    @Query('offerId') offerId: string,
    @Query('quantity') quantity: string,
    @Query('fulfillmentType') fulfillmentType = 'pickup',
  ) {
    const count = Number(quantity);
    if (!offerId || !Number.isInteger(count)) throw new BadRequestException('Paramètres invalides');
    return this.points.estimate(user.id, offerId, count, fulfillmentType);
  }
}
