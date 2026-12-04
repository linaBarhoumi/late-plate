import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityApi {
  initialize(options: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type: 'standard';
      theme: 'outline';
      size: 'large';
      text: 'continue_with';
      shape: 'pill';
      width: number;
    },
  ): void;
}

type WindowWithGoogle = Window & {
  google?: { accounts?: { id?: GoogleIdentityApi } };
};

@Injectable({ providedIn: 'root' })
export class GoogleIdentityService {
  private scriptRequest?: Promise<void>;
  private initialized = false;
  private activeCallback?: (idToken: string) => void;

  async renderButton(
    target: HTMLElement,
    onIdToken: (idToken: string) => void,
  ): Promise<() => void> {
    const clientId = environment.googleOAuthWebClientId.trim();
    if (!clientId) {
      throw new Error('Google web client ID is not configured');
    }

    await this.loadGoogleIdentityServices();
    const googleId = (window as WindowWithGoogle).google?.accounts?.id;
    if (!googleId) {
      throw new Error('Google Identity Services did not initialize');
    }

    this.activeCallback = onIdToken;
    if (!this.initialized) {
      googleId.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential) this.activeCallback?.(response.credential);
        },
      });
      this.initialized = true;
    }
    googleId.renderButton(target, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'pill',
      width: Math.max(
        120,
        Math.min(Math.floor(target.getBoundingClientRect().width), 400),
      ),
    });
    return () => {
      if (this.activeCallback === onIdToken) this.activeCallback = undefined;
      target.replaceChildren();
    };
  }

  private loadGoogleIdentityServices(): Promise<void> {
    if ((window as WindowWithGoogle).google?.accounts?.id) {
      return Promise.resolve();
    }
    if (this.scriptRequest) return this.scriptRequest;

    this.scriptRequest = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Google Identity Services failed to load'));
      document.head.appendChild(script);
    }).catch((error: unknown) => {
      this.scriptRequest = undefined;
      throw error;
    });

    return this.scriptRequest;
  }
}
