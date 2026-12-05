import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import {
  NativeGoogleSignInError,
  NativeGoogleSignInService,
} from './native-google-sign-in.service';

describe('NativeGoogleSignInService', () => {
  let service: NativeGoogleSignInService;
  let originalClientId: string;
  let initialize: ReturnType<typeof vi.spyOn>;
  let login: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    originalClientId = environment.googleOAuthWebClientId;
    Object.defineProperty(environment, 'googleOAuthWebClientId', {
      configurable: true,
      value: 'late-plate-web-client-id',
    });
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    initialize = vi.spyOn(SocialLogin, 'initialize').mockResolvedValue();
    login = vi.spyOn(SocialLogin, 'login').mockResolvedValue({
      provider: 'google',
      result: {
        responseType: 'online',
        idToken: 'google-id-token',
        accessToken: null,
        profile: {
          email: null,
          familyName: null,
          givenName: null,
          id: null,
          name: null,
          imageUrl: null,
        },
      },
    });
    service = new NativeGoogleSignInService();
  });

  afterEach(() => {
    Object.defineProperty(environment, 'googleOAuthWebClientId', {
      configurable: true,
      value: originalClientId,
    });
    vi.restoreAllMocks();
  });

  it('initializes native Google once with the web/server audience and returns only the ID token', async () => {
    await expect(service.signIn()).resolves.toBe('google-id-token');
    await expect(service.signIn()).resolves.toBe('google-id-token');

    expect(initialize).toHaveBeenCalledOnce();
    expect(initialize).toHaveBeenCalledWith({
      google: {
        webClientId: 'late-plate-web-client-id',
        mode: 'online',
      },
    });
    expect(login).toHaveBeenCalledWith({ provider: 'google', options: {} });
  });

  it('classifies user cancellation without returning a token', async () => {
    login.mockRejectedValue({ code: 'USER_CANCELLED' });
    await expect(service.signIn()).rejects.toMatchObject({ reason: 'cancelled' });
  });

  it('reports unavailable Google Play services', async () => {
    login.mockRejectedValue(new Error('Credential manager is not available'));
    await expect(service.signIn()).rejects.toMatchObject({ reason: 'not-available' });
  });

  it('rejects native sign-in when no web/server client ID is configured', async () => {
    Object.defineProperty(environment, 'googleOAuthWebClientId', {
      configurable: true,
      value: '',
    });
    await expect(service.signIn()).rejects.toBeInstanceOf(NativeGoogleSignInError);
    expect(initialize).not.toHaveBeenCalled();
  });
});
