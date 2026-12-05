import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OAuth2Client } from 'google-auth-library';
import { User } from '../users/user.entity';
import { UserIdentity } from '../users/user-identity.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PassportModule } from '@nestjs/passport';
import { JwtStrategy } from './strategies/jwt.strategy';
import {
  GOOGLE_OAUTH_CLIENT,
  GoogleTokenVerifier,
} from './google-token-verifier.service';

@Module({
  imports: [
    PassportModule,
    TypeOrmModule.forFeature([User, UserIdentity]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get<string>(
            'JWT_EXPIRES_IN',
            '1d',
          ) as JwtSignOptions['expiresIn'],
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,
    GoogleTokenVerifier,
    {
      provide: GOOGLE_OAUTH_CLIENT,
      useFactory: () => new OAuth2Client(),
    },
  ],
})
export class AuthModule {}
