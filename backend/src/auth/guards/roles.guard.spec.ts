import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../../users/user-role.enum';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  function createContext(role: UserRole | undefined): ExecutionContext {
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user: role ? { role } : undefined }),
      }),
    } as unknown as ExecutionContext;
  }

  it.each([UserRole.MERCHANT, UserRole.ADMIN])(
    'continues to authorize the %s role when allowed',
    (role) => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue([role]),
      } as unknown as Reflector;
      const guard = new RolesGuard(reflector);

      expect(guard.canActivate(createContext(role))).toBe(true);
      expect(reflector.getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, [
        undefined,
        undefined,
      ]);
    },
  );

  it('continues to reject a client for merchant-only access', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([UserRole.MERCHANT]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(createContext(UserRole.CLIENT))).toThrow(
      ForbiddenException,
    );
  });
});
