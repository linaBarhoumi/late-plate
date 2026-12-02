import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { User } from '../users/user.entity';
import {
  ListNotificationsDto,
  UpdateNotificationSettingsDto,
} from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Mes notifications (paginées)' })
  findAll(@CurrentUser() user: User, @Query() dto: ListNotificationsDto) {
    return this.notificationsService.findAll(user, dto);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Nombre de notifications non lues (cloche)' })
  countUnread(@CurrentUser() user: User) {
    return this.notificationsService.countUnread(user);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Mes préférences de notification' })
  getSettings(@CurrentUser() user: User) {
    return this.notificationsService.getSettings(user);
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Activer ou couper les notifications' })
  updateSettings(
    @CurrentUser() user: User,
    @Body() dto: UpdateNotificationSettingsDto,
  ) {
    return this.notificationsService.updateSettings(user, dto.enabled);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Tout marquer comme lu' })
  markAllRead(@CurrentUser() user: User) {
    return this.notificationsService.markAllRead(user);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Marquer une notification comme lue' })
  markRead(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notificationsService.markRead(user, id);
  }
}