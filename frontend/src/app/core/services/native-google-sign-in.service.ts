import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { environment } from '../../../environments/environment';

export type NativeGoogleSignInFailure =
  | 'cancelled'
  | 'not-available'
  | 'not-configured'
  | 'invalid-response'
  | 'failed';

export class NativeGoogleSignInError extends Error {
  constructor(readonly reason: NativeGoogleSignInFailure) {
    super(`Native Google sign-in ${reason}`);
    this.name = 'NativeGoogleSignInError';
  }
}

@Injectable({ providedIn: 'root' })
export class NativeGoogleSignInService {
  private initialization?: Promise<void>;

  async signIn(): Promise<string> {
    if (Capacitor.getPlatform() !== 'android') {
      throw new NativeGoogleSignInError('not-available');
    }

    const webClientId = environment.googleOAuthWebClientId.trim();
    if (!webClientId) {
      throw new NativeGoogleSignInError('not-configured');
    }

    try {
      await this.initialize(webClientId);
      const response = await SocialLogin.login({
        provider: 'google',
        options: {},
      });
      const result = response.result;
      if (result.responseType !== 'online' || !result.idToken) {
        throw new NativeGoogleSignInError('invalid-response');
      }
      return result.idToken;
    } catch (error) {
      if (error instanceof NativeGoogleSignInError) throw error;
      throw this.toSignInError(error);
    }
  }

  private initialize(webClientId: string): Promise<void> {
    if (!this.initialization) {
      this.initialization = SocialLogin.initialize({
        google: { webClientId, mode: 'online' },
      }).catch((error: unknown) => {
        this.initialization = undefined;
        throw error;
      });
    }
    return this.initialization;
  }

  private toSignInError(error: unknown): NativeGoogleSignInError {
    const candidate = error as { code?: unknown; message?: unknown } | null;
    if (candidate?.code === 'USER_CANCELLED') {
      return new NativeGoogleSignInError('cancelled');
    }
    const message =
      typeof candidate?.message === 'string' ? candidate.message.toLowerCase() : '';
    if (/oauth|developer console|signing.sha1|package name/.test(message)) {
      return new NativeGoogleSignInError('not-configured');
    }
    if (/play services|credential|google account|no credentials|not available/.test(message)) {
      return new NativeGoogleSignInError('not-available');
    }
    return new NativeGoogleSignInError('failed');
  }
}
