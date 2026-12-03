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
  Post,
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
import { NotificationDevicesService } from './notification-devices.service';
import { RegisterNotificationDeviceDto } from './dto/register-notification-device.dto';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly devicesService: NotificationDevicesService,
  ) {}

  @Post('devices')
  @ApiOperation({ summary: "Register or refresh this user's push device" })
  registerDevice(
    @CurrentUser() user: User,
    @Body() dto: RegisterNotificationDeviceDto,
  ) {
    return this.devicesService.register(user, dto);
  }

  @Delete('devices/:deviceId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Unregister one of this user's push devices" })
  unregisterDevice(
    @CurrentUser() user: User,
    @Param('deviceId') deviceId: string,
  ) {
    return this.devicesService.unregister(user, deviceId);
  }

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
  markRead(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.notificationsService.markRead(user, id);
  }
}
