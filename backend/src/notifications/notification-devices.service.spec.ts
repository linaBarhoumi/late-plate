import { ConflictException, NotFoundException } from '@nestjs/common';
import { QueryFailedError, Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { NotificationDevice } from './notification-device.entity';
import { NotificationDevicesService } from './notification-devices.service';

describe('NotificationDevicesService', () => {
  const repository = {
    upsert: jest.fn(),
    findOneBy: jest.fn(),
    delete: jest.fn(),
  };
  const service = new NotificationDevicesService(
    repository as unknown as Repository<NotificationDevice>,
  );
  const user = { id: 'user-a' } as User;
  const dto = {
    deviceId: 'installation-a',
    platform: 'android' as const,
    token: 'private-fcm-token',
  };

  beforeEach(() => jest.resetAllMocks());

  it('registers a device and does not return its token', async () => {
    repository.findOneBy.mockResolvedValue({
      ...dto,
      userId: user.id,
      updatedAt: new Date('2026-12-03T00:00:00Z'),
    });

    const result = await service.register(user, dto);

    expect(repository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: user.id, ...dto }),
      { conflictPaths: ['deviceId'] },
    );
    expect(result).toEqual({
      deviceId: dto.deviceId,
      platform: dto.platform,
      updatedAt: expect.any(Date),
    });
    expect(JSON.stringify(result)).not.toContain(dto.token);
  });

  it('refreshes a token through the user and installation upsert key', async () => {
    repository.findOneBy.mockResolvedValue({ ...dto, token: 'rotated-token' });
    await service.register(user, { ...dto, token: 'rotated-token' });
    expect(repository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ token: 'rotated-token' }),
      { conflictPaths: ['deviceId'] },
    );
  });

  it('reassigns the same installation to the authenticated account when the token matches', async () => {
    repository.findOneBy
      .mockResolvedValueOnce({ userId: 'user-old', token: dto.token })
      .mockResolvedValueOnce({ ...dto, userId: user.id });
    await service.register(user, dto);
    expect(repository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: user.id, deviceId: dto.deviceId }),
      { conflictPaths: ['deviceId'] },
    );
  });

  it('does not take over another account’s installation with a different token', async () => {
    repository.findOneBy.mockResolvedValue({
      userId: 'user-old',
      token: 'different-token',
    });
    await expect(service.register(user, dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repository.upsert).not.toHaveBeenCalled();
  });

  it('rejects a token already owned by a different device or account', async () => {
    repository.upsert.mockRejectedValue(
      new QueryFailedError('insert', [], { code: '23505' }),
    );
    await expect(service.register(user, dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repository.findOneBy).toHaveBeenCalledTimes(1);
  });

  it('deletes only the authenticated user’s device', async () => {
    repository.delete.mockResolvedValue({ affected: 1 });
    await expect(service.unregister(user, dto.deviceId)).resolves.toEqual({
      removed: true,
    });
    expect(repository.delete).toHaveBeenCalledWith({
      userId: user.id,
      deviceId: dto.deviceId,
    });
  });

  it('returns not found for another user’s device', async () => {
    repository.delete.mockResolvedValue({ affected: 0 });
    await expect(service.unregister(user, dto.deviceId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repository.delete).toHaveBeenCalledWith({
      userId: user.id,
      deviceId: dto.deviceId,
    });
  });
});
