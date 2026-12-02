import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Offer } from '../offers/offer.entity';
import { Reservation } from '../reservations/reservation.entity';
import { Shop } from '../shops/shop.entity';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';
import { AdminService } from './admin.service';

function makeUser(overrides: Partial<User>): User {
  return {
    id: 'user-id',
    email: 'user@test.com',
    passwordHash: 'secret-hash',
    fullName: 'Test User',
    phone: null,
    role: UserRole.CLIENT,
    isActive: true,
    createdAt: new Date('2026-11-26T12:00:00.000Z'),
    ...overrides,
  } as User;
}

describe('AdminService user status', () => {
  const admin = makeUser({ id: 'admin-id', role: UserRole.ADMIN });

  function setup(found: User | null) {
    const usersRepository = {
      findOne: jest.fn().mockResolvedValue(found),
      save: jest.fn(async (entity) => entity),
    };
    const service = new AdminService(
      usersRepository as unknown as Repository<User>,
      {} as Repository<Shop>,
      {} as Repository<Offer>,
      {} as Repository<Reservation>,
    );
    return { service, usersRepository };
  }

  it('suspends a client account without exposing the password hash', async () => {
    const { service, usersRepository } = setup(makeUser({}));

    const result = await service.updateUserStatus('user-id', false, admin);

    expect(usersRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: false }),
    );
    expect(result.isActive).toBe(false);
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('reactivates a suspended account', async () => {
    const { service } = setup(makeUser({ isActive: false }));

    const result = await service.updateUserStatus('user-id', true, admin);

    expect(result.isActive).toBe(true);
  });

  it('refuses to change the admin’s own account', async () => {
    const { service, usersRepository } = setup(admin);

    await expect(
      service.updateUserStatus('admin-id', false, admin),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(usersRepository.save).not.toHaveBeenCalled();
  });

  it('refuses to suspend another administrator', async () => {
    const { service, usersRepository } = setup(
      makeUser({ id: 'other-admin', role: UserRole.ADMIN }),
    );

    await expect(
      service.updateUserStatus('other-admin', false, admin),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(usersRepository.save).not.toHaveBeenCalled();
  });

  it('answers not found for an unknown user', async () => {
    const { service } = setup(null);

    await expect(
      service.updateUserStatus('missing', false, admin),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});