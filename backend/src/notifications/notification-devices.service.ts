import {
  ConflictException,
  InternalServerErrorException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { RegisterNotificationDeviceDto } from './dto/register-notification-device.dto';
import { NotificationDevice } from './notification-device.entity';

@Injectable()
export class NotificationDevicesService {
  constructor(
    @InjectRepository(NotificationDevice)
    private readonly devicesRepository: Repository<NotificationDevice>,
  ) {}

  async register(user: User, dto: RegisterNotificationDeviceDto) {
    const current = await this.devicesRepository.findOneBy({
      deviceId: dto.deviceId,
    });
    if (current && current.userId !== user.id && current.token !== dto.token) {
      throw new ConflictException(
        'This installation is registered to another account.',
      );
    }

    try {
      await this.devicesRepository.upsert(
        {
          userId: user.id,
          deviceId: dto.deviceId,
          platform: dto.platform,
          token: dto.token,
          updatedAt: new Date(),
        },
        { conflictPaths: ['deviceId'] },
      );
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          'This FCM token is already registered to another device or account.',
        );
      }
      throw error;
    }

    const device = await this.devicesRepository.findOneBy({
      userId: user.id,
      deviceId: dto.deviceId,
    });
    if (!device) {
      throw new InternalServerErrorException(
        'Notification device registration could not be confirmed.',
      );
    }
    return {
      deviceId: device.deviceId,
      platform: device.platform,
      updatedAt: device.updatedAt,
    };
  }

  async unregister(user: User, deviceId: string) {
    const result = await this.devicesRepository.delete({
      userId: user.id,
      deviceId,
    });
    if (!result.affected) {
      throw new NotFoundException('Notification device not found.');
    }
    return { removed: true };
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string } | undefined)?.code === '23505'
    );
  }
}
