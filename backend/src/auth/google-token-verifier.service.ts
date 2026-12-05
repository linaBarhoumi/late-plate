import {
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isEmail } from 'class-validator';
import { OAuth2Client, TokenPayload } from 'google-auth-library';

export const GOOGLE_OAUTH_CLIENT = Symbol('GOOGLE_OAUTH_CLIENT');

export interface VerifiedGoogleIdentity {
  subject: string;
  email: string;
  name: string | null;
}

type GoogleVerifierClient = Pick<OAuth2Client, 'verifyIdToken'>;

@Injectable()
export class GoogleTokenVerifier {
  constructor(
    private readonly config: ConfigService,
    @Inject(GOOGLE_OAUTH_CLIENT)
    private readonly googleClient: GoogleVerifierClient,
  ) {}

  async verify(idToken: string): Promise<VerifiedGoogleIdentity> {
    const audiences = [
      this.config.get<string>('GOOGLE_OAUTH_WEB_CLIENT_ID'),
      this.config.get<string>('GOOGLE_OAUTH_ANDROID_CLIENT_ID'),
    ]
      .map((audience) => audience?.trim())
      .filter((audience): audience is string => Boolean(audience));

    if (audiences.length === 0) {
      throw new ServiceUnavailableException(
        'Google sign-in is not configured',
      );
    }

    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: audiences,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Google ID token is invalid');
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    const audience = payload?.aud;
    if (
      !payload ||
      !['accounts.google.com', 'https://accounts.google.com'].includes(
        payload.iss,
      ) ||
      !payload.exp ||
      payload.exp <= nowSeconds ||
      !audience ||
      !audiences.includes(audience) ||
      typeof payload.sub !== 'string' ||
      payload.sub.trim().length === 0 ||
      payload.sub !== payload.sub.trim() ||
      payload.email_verified !== true ||
      typeof payload.email !== 'string' ||
      !isEmail(payload.email.trim())
    ) {
      throw new UnauthorizedException('Google ID token is invalid');
    }

    return {
      subject: payload.sub,
      email: payload.email.trim().toLowerCase(),
      name:
        typeof payload.name === 'string' && payload.name.trim()
          ? payload.name.trim()
          : null,
    };
  }
}
