import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Offer } from '../offers/offer.entity';
import { Reservation } from '../reservations/reservation.entity';
import { Shop } from '../shops/shop.entity';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';
import { AdminService } from './admin.service';
import { AdminAuditLog } from './admin-audit-log.entity';
import { AdminController } from './admin.controller';
import { AdminCatalogController } from './admin-catalog.controller';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Reflector } from '@nestjs/core';
import { ForbiddenException } from '@nestjs/common';
import { OffersService } from '../offers/offers.service';
import { ReservationsService } from '../reservations/reservations.service';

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
      count: jest.fn().mockResolvedValue(1),
    };
    const auditRepository = { create: jest.fn((row) => row), save: jest.fn().mockResolvedValue({}) };
    const service = new AdminService(
      usersRepository as unknown as Repository<User>,
      {} as Repository<Shop>,
      {} as Repository<Offer>,
      {} as Repository<Reservation>,
      auditRepository as unknown as Repository<AdminAuditLog>,
    );
    return { service, usersRepository, auditRepository };
  }

  it('suspends a client account without exposing the password hash', async () => {
    const { service, usersRepository, auditRepository } = setup(makeUser({}));

    const result = await service.updateUserStatus('user-id', false, admin);

    expect(usersRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: false }),
    );
    expect(result.isActive).toBe(false);
    expect(result).not.toHaveProperty('passwordHash');
    expect(auditRepository.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.suspended', targetType: 'user', targetId: 'user-id' }));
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

  it('allows suspending another administrator when another active admin remains', async () => {
    const { service, usersRepository, auditRepository } = setup(makeUser({ id: 'other-admin', role: UserRole.ADMIN }));
    usersRepository.count.mockResolvedValue(2);
    await expect(service.updateUserStatus('other-admin', false, admin)).resolves.toMatchObject({ isActive: false });
    expect(auditRepository.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.suspended', targetId: 'other-admin' }));
  });

  it('keeps the last active administrator protected from suspension', async () => {
    const { service, usersRepository, auditRepository } = setup(makeUser({ id: 'other-admin', role: UserRole.ADMIN }));
    await expect(service.updateUserStatus('other-admin', false, admin)).rejects.toBeInstanceOf(BadRequestException);
    expect(usersRepository.save).not.toHaveBeenCalled();
    expect(auditRepository.save).not.toHaveBeenCalled();
  });

  it('answers not found for an unknown user', async () => {
    const { service } = setup(null);

    await expect(
      service.updateUserStatus('missing', false, admin),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('Admin route authorization', () => {
  it('requires JWT and the admin role on admin controllers', () => {
    for (const controller of [AdminController, AdminCatalogController]) {
      const guards = Reflect.getMetadata('__guards__', controller) as unknown[];
      const roles = Reflect.getMetadata('roles', controller) as UserRole[];
      expect(guards).toContain(RolesGuard);
      expect(roles).toEqual([UserRole.ADMIN]);
    }
  });

  it('denies client access and permits the authenticated admin role', () => {
    const guard = new RolesGuard(new Reflector());
    const context = (role: UserRole) => ({
      getHandler: () => AdminController.prototype.getStats,
      getClass: () => AdminController,
      switchToHttp: () => ({ getRequest: () => ({ user: { id: `${role}-1`, role } }) }),
    }) as any;
    expect(() => guard.canActivate(context(UserRole.CLIENT))).toThrow(ForbiddenException);
    expect(guard.canActivate(context(UserRole.ADMIN))).toBe(true);
  });
});

describe('Admin action audit', () => {
  it('records eligible offer and reservation cancellations after existing business services succeed', async () => {
    const adminUser = makeUser({ id: 'admin-id', role: UserRole.ADMIN });
    const adminService = { auditAction: jest.fn().mockResolvedValue(undefined) };
    const offersService = { cancel: jest.fn().mockResolvedValue({ title: 'Basket' }) };
    const reservationsService = { remove: jest.fn().mockResolvedValue(undefined) };
    const controller = new AdminController(
      adminService as unknown as AdminService,
      offersService as unknown as OffersService,
      reservationsService as unknown as ReservationsService,
    );

    await controller.cancelOffer('offer-id', adminUser);
    await controller.cancelReservation('reservation-id', adminUser);

    expect(adminService.auditAction).toHaveBeenNthCalledWith(1, adminUser, 'offer.cancelled', 'offer', 'offer-id', { title: 'Basket' });
    expect(adminService.auditAction).toHaveBeenNthCalledWith(2, adminUser, 'reservation.cancelled', 'reservation', 'reservation-id');
  });
});
