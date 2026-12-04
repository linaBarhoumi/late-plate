import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';

describe('AuthService', () => {
  let service: AuthService;
  let usersRepository: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let identitiesRepository: { findOne: jest.Mock };
  let jwtService: { signAsync: jest.Mock };

  beforeEach(() => {
    usersRepository = {
      findOne: jest.fn(),
      create: jest.fn((user: Partial<User>) => user),
      save: jest.fn(async (user: Partial<User>) => ({
        id: 'user-id',
        email: user.email,
        passwordHash: user.passwordHash,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
        createdAt: new Date('2026-11-26T12:00:00.000Z'),
      })),
    };
    jwtService = { signAsync: jest.fn().mockResolvedValue('test-access-token') };
    identitiesRepository = { findOne: jest.fn() };
    service = new AuthService(
      usersRepository as unknown as Repository<User>,
      identitiesRepository as never,
      { transaction: jest.fn() } as never,
      jwtService as unknown as JwtService,
      { verify: jest.fn() } as never,
    );
  });

  it.each([
    ['without a role', undefined],
    ['with merchant role', UserRole.MERCHANT],
    ['with admin role', UserRole.ADMIN],
  ])('registers a client %s', async (_description, role) => {
    const input = {
      email: 'sara@example.com',
      password: 'MotDePasse123',
      fullName: 'Sara Ben Ali',
      phone: '+21612345678',
      ...(role ? { role } : {}),
    } as RegisterDto;

    const result = await service.register(input);
    const savedUser = usersRepository.create.mock.calls[0][0] as User;

    expect(savedUser.role).toBe(UserRole.CLIENT);
    expect(savedUser.email).toBe(input.email);
    expect(savedUser.fullName).toBe(input.fullName);
    expect(savedUser.phone).toBe(input.phone);
    expect(await compare(input.password, savedUser.passwordHash)).toBe(true);
    expect(result).toEqual({
      id: 'user-id',
      email: input.email,
      fullName: input.fullName,
      phone: input.phone,
      role: UserRole.CLIENT,
      createdAt: '2026-11-26T12:00:00.000Z',
    });
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('logs in a registered user and returns a JWT and user profile', async () => {
    usersRepository.findOne.mockResolvedValue({
      id: 'user-id',
      email: 'sara@example.com',
      passwordHash: await hash('MotDePasse123', 4),
      fullName: 'Sara Ben Ali',
      phone: null,
      role: UserRole.CLIENT,
      createdAt: new Date('2026-11-26T12:00:00.000Z'),
    });

    const result = await service.login({
      email: 'sara@example.com',
      password: 'MotDePasse123',
    });

    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 'user-id',
      role: UserRole.CLIENT,
    });
    expect(result).toEqual({
      accessToken: 'test-access-token',
      user: {
        id: 'user-id',
        email: 'sara@example.com',
        fullName: 'Sara Ben Ali',
        phone: null,
        role: UserRole.CLIENT,
        createdAt: '2026-11-26T12:00:00.000Z',
      },
    });
  });

  it('returns generic invalid credentials for an account without a password hash', async () => {
    usersRepository.findOne.mockResolvedValue({
      id: 'google-user-id',
      email: 'sara@example.com',
      passwordHash: null,
      fullName: 'Sara Ben Ali',
      phone: null,
      role: UserRole.CLIENT,
      isActive: true,
      createdAt: new Date('2026-11-26T12:00:00.000Z'),
    });

    await expect(
      service.login({ email: 'sara@example.com', password: 'any-password' }),
    ).rejects.toThrow('Email ou mot de passe incorrect');
    expect(jwtService.signAsync).not.toHaveBeenCalled();
  });
});
