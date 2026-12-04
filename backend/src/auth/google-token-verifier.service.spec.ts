import { UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoginTicket, OAuth2Client, TokenPayload } from 'google-auth-library';
import { GoogleTokenVerifier } from './google-token-verifier.service';

describe('GoogleTokenVerifier', () => {
  const configValues: Record<string, string | undefined> = {
    GOOGLE_OAUTH_WEB_CLIENT_ID: 'web-client-id',
    GOOGLE_OAUTH_ANDROID_CLIENT_ID: 'android-client-id',
  };
  let verifyIdToken: jest.Mock;
  let verifier: GoogleTokenVerifier;

  const payload = (overrides: Partial<TokenPayload> = {}): TokenPayload => ({
    iss: 'https://accounts.google.com',
    aud: 'web-client-id',
    exp: Math.floor(Date.now() / 1000) + 300,
    sub: 'google-subject-123',
    email: 'Person@Example.com',
    email_verified: true,
    name: 'Person Example',
    ...overrides,
  });

  beforeEach(() => {
    verifyIdToken = jest.fn().mockResolvedValue({
      getPayload: () => payload(),
    } as unknown as LoginTicket);
    verifier = new GoogleTokenVerifier(
      {
        get: (key: string) => configValues[key],
      } as ConfigService,
      { verifyIdToken } as unknown as OAuth2Client,
    );
  });

  it('verifies only configured audiences and returns normalized signed claims', async () => {
    await expect(verifier.verify('signed-id-token')).resolves.toEqual({
      subject: 'google-subject-123',
      email: 'person@example.com',
      name: 'Person Example',
    });
    expect(verifyIdToken).toHaveBeenCalledWith({
      idToken: 'signed-id-token',
      audience: ['web-client-id', 'android-client-id'],
    });
  });

  it('rejects an invalid token', async () => {
    verifyIdToken.mockRejectedValue(new Error('signature invalid'));
    await expect(verifier.verify('invalid-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a token with a wrong audience', async () => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => payload({ aud: 'unconfigured-client-id' }),
    });
    await expect(verifier.verify('token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an expired token', async () => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => payload({ exp: Math.floor(Date.now() / 1000) - 1 }),
    });
    await expect(verifier.verify('token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it.each([
    ['unverified email', { email_verified: false }],
    ['missing email', { email: undefined }],
    ['malformed email', { email: 'not-an-email' }],
    ['missing subject', { sub: '' }],
  ])('rejects a token with %s', async (_label, claims) => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => payload(claims),
    });
    await expect(verifier.verify('token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('fails safely when no Google audience is configured', async () => {
    const unconfigured = new GoogleTokenVerifier(
      { get: () => undefined } as unknown as ConfigService,
      { verifyIdToken } as unknown as OAuth2Client,
    );
    await expect(unconfigured.verify('token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(verifyIdToken).not.toHaveBeenCalled();
  });
});
