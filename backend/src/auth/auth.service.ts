import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { DataSource, Repository } from 'typeorm';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';
import { UserIdentity } from '../users/user-identity.entity';
import { AuthUserDto } from './dto/auth-user.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { LoginResponseDto } from './dto/login-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleTokenVerifier } from './google-token-verifier.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(UserIdentity)
    private readonly identitiesRepository: Repository<UserIdentity>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly jwtService: JwtService,
    private readonly googleTokenVerifier: GoogleTokenVerifier,
  ) {}

  async register(dto: RegisterDto): Promise<AuthUserDto> {
    const existing = await this.usersRepository.findOne({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('Cet email est déjà utilisé');
    }

    const passwordHash = await hash(dto.password, 10);

    const user = await this.usersRepository.save(
      this.usersRepository.create({
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        phone: dto.phone ?? null,
        role: UserRole.CLIENT,
      }),
    );

    return this.toAuthUser(user);
  }

  async login(dto: LoginDto): Promise<LoginResponseDto> {
    const user = await this.usersRepository.findOne({
      where: { email: dto.email },
    });

    const passwordOk = user?.passwordHash
      ? await compare(dto.password, user.passwordHash)
      : false;

    if (!user || !passwordOk) {
      throw new UnauthorizedException('Email ou mot de passe incorrect');
    }

    // Vérifié après le mot de passe : on ne révèle pas l'état d'un compte
    // à quelqu'un qui ne connaît pas son mot de passe.
    return this.issueJwt(user);
  }

  async signInWithGoogle(dto: GoogleLoginDto): Promise<LoginResponseDto> {
    const googleIdentity = await this.googleTokenVerifier.verify(dto.idToken);
    const identityWhere = {
      provider: 'google',
      providerSubject: googleIdentity.subject,
    };

    const existingIdentity = await this.identitiesRepository.findOne({
      where: identityWhere,
      relations: { user: true },
    });
    if (existingIdentity?.user) {
      return this.issueJwt(existingIdentity.user);
    }

    const existingEmail = await this.usersRepository.findOne({
      where: { email: googleIdentity.email },
    });
    if (existingEmail) {
      throw new ConflictException(
        'An account already exists with this email. Sign in with that account to link Google.',
      );
    }

    let user: User;
    try {
      user = await this.dataSource.transaction(async (manager) => {
        const users = manager.getRepository(User);
        const identities = manager.getRepository(UserIdentity);
        const emailOwner = await users.findOne({
          where: { email: googleIdentity.email },
        });
        if (emailOwner) {
          throw new ConflictException(
            'An account already exists with this email. Sign in with that account to link Google.',
          );
        }

        const createdUser = await users.save(
          users.create({
            email: googleIdentity.email,
            fullName:
              googleIdentity.name ?? googleIdentity.email.split('@')[0],
            phone: null,
            passwordHash: null,
            role: UserRole.CLIENT,
            isActive: true,
          }),
        );
        await identities.save(
          identities.create({
            userId: createdUser.id,
            provider: 'google',
            providerSubject: googleIdentity.subject,
            email: googleIdentity.email,
          }),
        );
        return createdUser;
      });
    } catch (error) {
      if (!this.isUniqueConstraintViolation(error)) {
        throw error;
      }

      const racedIdentity = await this.identitiesRepository.findOne({
        where: identityWhere,
        relations: { user: true },
      });
      if (racedIdentity?.user) {
        return this.issueJwt(racedIdentity.user);
      }

      const racedEmail = await this.usersRepository.findOne({
        where: { email: googleIdentity.email },
      });
      if (racedEmail) {
        throw new ConflictException(
          'An account already exists with this email. Sign in with that account to link Google.',
        );
      }
      throw error;
    }

    return this.issueJwt(user);
  }

  getProfile(user: User): AuthUserDto {
    return this.toAuthUser(user);
  }

  private toAuthUser(user: User): AuthUserDto {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    };
  }

  private async issueJwt(user: User): Promise<LoginResponseDto> {
    if (user.isActive === false) {
      throw new ForbiddenException('Ce compte est suspendu');
    }
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
    });
    return { accessToken, user: this.toAuthUser(user) };
  }

  private isUniqueConstraintViolation(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const candidate = error as {
      code?: unknown;
      driverError?: { code?: unknown };
    };
    return candidate.code === '23505' || candidate.driverError?.code === '23505';
  }
}
