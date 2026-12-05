import {
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { UserIdentity } from '../users/user-identity.entity';
import { UserRole } from '../users/user-role.enum';
import { AuthService } from './auth.service';
import { GoogleTokenVerifier } from './google-token-verifier.service';

describe('AuthService Google sign-in', () => {
  const googleClaims = {
    subject: 'google-subject-123',
    email: 'person@example.com',
    name: 'Person Example',
  };
  let service: AuthService;
  let usersRepository: Record<string, jest.Mock>;
  let identitiesRepository: Record<string, jest.Mock>;
  let transactionUsers: Record<string, jest.Mock>;
  let transactionIdentities: Record<string, jest.Mock>;
  let transaction: jest.Mock;
  let jwt: { signAsync: jest.Mock };
  let verifier: { verify: jest.Mock };

  const createdUser = (values: Partial<User> = {}): User =>
    ({
      id: 'google-user-id',
      email: googleClaims.email,
      fullName: googleClaims.name,
      phone: null,
      passwordHash: null,
      role: UserRole.CLIENT,
      isActive: true,
      createdAt: new Date('2026-12-01T12:00:00.000Z'),
      ...values,
    }) as User;

  beforeEach(() => {
    const user = createdUser();
    usersRepository = {
      findOne: jest.fn().mockResolvedValue(null),
    };
    identitiesRepository = {
      findOne: jest.fn().mockResolvedValue(null),
    };
    transactionUsers = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((values) => values),
      save: jest.fn().mockResolvedValue(user),
    };
    transactionIdentities = {
      create: jest.fn((values) => values),
      save: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      getRepository: jest.fn((entity) =>
        entity === User ? transactionUsers : transactionIdentities,
      ),
    };
    transaction = jest.fn((callback) => callback(manager));
    jwt = { signAsync: jest.fn().mockResolvedValue('signed-jwt') };
    verifier = { verify: jest.fn().mockResolvedValue(googleClaims) };
    service = new AuthService(
      usersRepository as unknown as Repository<User>,
      identitiesRepository as unknown as Repository<UserIdentity>,
      { transaction } as unknown as DataSource,
      jwt as unknown as JwtService,
      verifier as unknown as GoogleTokenVerifier,
    );
  });

  it('creates a new passwordless client and Google identity atomically', async () => {
    await expect(service.signInWithGoogle({ idToken: 'id-token' })).resolves.toMatchObject({
      accessToken: 'signed-jwt',
      user: { id: 'google-user-id', role: UserRole.CLIENT },
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(transactionUsers.save).toHaveBeenCalledWith(
      expect.objectContaining({
        email: googleClaims.email,
        passwordHash: null,
        role: UserRole.CLIENT,
      }),
    );
    expect(transactionIdentities.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'google-user-id',
        provider: 'google',
        providerSubject: googleClaims.subject,
        email: googleClaims.email,
      }),
    );
    expect(jwt.signAsync).toHaveBeenCalledWith({
      sub: 'google-user-id',
      role: UserRole.CLIENT,
    });
  });

  it('signs in a returning identity without creating another user', async () => {
    identitiesRepository.findOne.mockResolvedValue({ user: createdUser() });
    await expect(
      service.signInWithGoogle({ idToken: 'id-token' }),
    ).resolves.toMatchObject({ accessToken: 'signed-jwt' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('does not automatically link a verified email to an existing account', async () => {
    usersRepository.findOne.mockResolvedValue(createdUser());
    await expect(
      service.signInWithGoogle({ idToken: 'id-token' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects a suspended Google account', async () => {
    identitiesRepository.findOne.mockResolvedValue({
      user: createdUser({ isActive: false }),
    });
    await expect(
      service.signInWithGoogle({ idToken: 'id-token' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('recovers from a concurrent duplicate identity insert', async () => {
    const existing = { user: createdUser() };
    identitiesRepository.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);
    transactionIdentities.save.mockRejectedValue({
      code: '23505',
      driverError: { code: '23505' },
    });

    await expect(
      service.signInWithGoogle({ idToken: 'id-token' }),
    ).resolves.toMatchObject({ accessToken: 'signed-jwt' });
    expect(identitiesRepository.findOne).toHaveBeenCalledTimes(2);
  });
});
