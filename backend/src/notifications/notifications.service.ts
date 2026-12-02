import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { ListNotificationsDto } from './dto/notifications.dto';
import { Notification } from './notification.entity';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  async findAll(user: User, dto: ListNotificationsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;

    const [rows, total] = await this.notificationsRepository.findAndCount({
      where: {
        userId: user.id,
        ...(dto.unreadOnly ? { readAt: IsNull() } : {}),
      },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      items: rows.map((row) => this.toResponse(row)),
      total,
      page,
      limit,
    };
  }

  async countUnread(user: User) {
    const count = await this.notificationsRepository.count({
      where: { userId: user.id, readAt: IsNull() },
    });
    return { count };
  }

  async markRead(user: User, id: string) {
    // Une notification n'est visible que par son propriétaire
    const notification = await this.notificationsRepository.findOne({
      where: { id, userId: user.id },
    });
    if (!notification) {
      throw new NotFoundException('Notification introuvable');
    }
    if (!notification.readAt) {
      notification.readAt = new Date();
      await this.notificationsRepository.save(notification);
    }
    return this.toResponse(notification);
  }

  async markAllRead(user: User) {
    const result = await this.notificationsRepository.update(
      { userId: user.id, readAt: IsNull() },
      { readAt: new Date() },
    );
    return { updated: result.affected ?? 0 };
  }

  async getSettings(user: User) {
    const row = await this.usersRepository.findOne({
      where: { id: user.id },
      select: { id: true, notificationsEnabled: true },
    });
    return { enabled: row?.notificationsEnabled ?? true };
  }

  async updateSettings(user: User, enabled: boolean) {
    await this.usersRepository.update(user.id, {
      notificationsEnabled: enabled,
    });
    return { enabled };
  }

  private toResponse(row: Notification) {
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      offerId: row.offerId,
      shopId: row.shopId,
      isRead: row.readAt !== null,
      createdAt: row.createdAt,
    };
  }
}