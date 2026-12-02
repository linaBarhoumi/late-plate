import { NotFoundException } from '@nestjs/common';
import { IsNull, Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { NotificationType } from './notification-type.enum';
import { Notification } from './notification.entity';
import { NotificationsService } from './notifications.service';

function setup() {
  const notificationsRepository = {
    findAndCount: jest.fn(),
    count: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(async (entity) => entity),
    update: jest.fn().mockResolvedValue({ affected: 3 }),
  };
  const usersRepository = {
    findOne: jest.fn(),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const service = new NotificationsService(
    notificationsRepository as unknown as Repository<Notification>,
    usersRepository as unknown as Repository<User>,
  );
  return { service, notificationsRepository, usersRepository };
}

const user = { id: 'user-id' } as User;

function row(readAt: Date | null): Notification {
  return {
    id: 'n1',
    userId: 'user-id',
    type: NotificationType.NEW_OFFER,
    title: 'Nouvelle offre',
    body: 'Panier boulangerie',
    offerId: 'offer-id',
    shopId: null,
    readAt,
    createdAt: new Date('2026-12-02T10:00:00.000Z'),
  };
}

describe('NotificationsService', () => {
  it('lists only my notifications with pagination and an isRead flag', async () => {
    const { service, notificationsRepository } = setup();
    notificationsRepository.findAndCount.mockResolvedValue([
      [row(null), row(new Date())],
      2,
    ]);

    const result = await service.findAll(user, {
      page: 2,
      limit: 10,
      unreadOnly: true,
    });

    expect(notificationsRepository.findAndCount).toHaveBeenCalledWith({
      where: { userId: 'user-id', readAt: IsNull() },
      order: { createdAt: 'DESC' },
      skip: 10,
      take: 10,
    });
    expect(result.total).toBe(2);
    expect(result.items.map((item) => item.isRead)).toEqual([false, true]);
  });

  it('counts only unread notifications of the user', async () => {
    const { service, notificationsRepository } = setup();
    notificationsRepository.count.mockResolvedValue(4);

    await expect(service.countUnread(user)).resolves.toEqual({ count: 4 });
    expect(notificationsRepository.count).toHaveBeenCalledWith({
      where: { userId: 'user-id', readAt: IsNull() },
    });
  });

  it('marks a notification as read once', async () => {
    const { service, notificationsRepository } = setup();
    notificationsRepository.findOne.mockResolvedValue(row(null));

    const result = await service.markRead(user, 'n1');

    expect(result.isRead).toBe(true);
    expect(notificationsRepository.save).toHaveBeenCalledTimes(1);
  });

  it('does not save again an already read notification', async () => {
    const { service, notificationsRepository } = setup();
    notificationsRepository.findOne.mockResolvedValue(row(new Date()));

    await service.markRead(user, 'n1');

    expect(notificationsRepository.save).not.toHaveBeenCalled();
  });

  it("returns 404 for someone else's notification", async () => {
    const { service, notificationsRepository } = setup();
    notificationsRepository.findOne.mockResolvedValue(null);

    await expect(service.markRead(user, 'n1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(notificationsRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'n1', userId: 'user-id' },
    });
  });

  it('marks all unread notifications of the user as read', async () => {
    const { service, notificationsRepository } = setup();

    await expect(service.markAllRead(user)).resolves.toEqual({ updated: 3 });
    expect(notificationsRepository.update).toHaveBeenCalledWith(
      { userId: 'user-id', readAt: IsNull() },
      { readAt: expect.any(Date) },
    );
  });

  it('stores the notification preference of the user', async () => {
    const { service, usersRepository } = setup();

    await expect(service.updateSettings(user, false)).resolves.toEqual({
      enabled: false,
    });
    expect(usersRepository.update).toHaveBeenCalledWith('user-id', {
      notificationsEnabled: false,
    });
  });
});