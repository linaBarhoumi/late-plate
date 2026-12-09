import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Capacitor } from '@capacitor/core';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { GoogleIdentityService } from '../../core/services/google-identity.service';
import {
  NativeGoogleSignInError,
  NativeGoogleSignInService,
} from '../../core/services/native-google-sign-in.service';
import { environment } from '../../../environments/environment';
import { Subscription } from 'rxjs';
import { PENDING_AUTH_REDIRECT_KEY } from '../../core/auth.guard';

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './auth-page.component.html',
  styleUrl: './auth-page.component.scss',
})
export class AuthPageComponent implements AfterViewInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly googleIdentity = inject(GoogleIdentityService);
  private readonly nativeGoogleSignIn = inject(NativeGoogleSignInService);
  private readonly router = inject(Router);
  readonly isRegister = computed(() => this.route.snapshot.parent?.data['mode'] === 'register');
  readonly name = signal('');
  readonly email = signal('');
  readonly password = signal('');
  readonly confirmPassword = signal('');
  readonly phone = signal('');
  readonly submitting = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly googleConfigured = Boolean(environment.googleOAuthWebClientId.trim());
  readonly isAndroidNative = Capacitor.getPlatform() === 'android';
  readonly isWebPlatform = Capacitor.getPlatform() === 'web';
  @ViewChild('googleButton') private googleButton?: ElementRef<HTMLElement>;
  private releaseGoogleButton?: () => void;
  private destroyed = false;
  private googleSessionSubscription?: Subscription;

  ngAfterViewInit(): void {
    if (this.googleConfigured && this.isWebPlatform && this.googleButton) {
      void this.googleIdentity
        .renderButton(this.googleButton.nativeElement, (idToken) =>
          this.handleGoogleCredential(idToken),
        )
        .then((release) => {
          if (this.destroyed) release();
          else this.releaseGoogleButton = release;
        })
        .catch(() => {
          if (!this.destroyed) {
            this.error.set(
              'Google sign-in is temporarily unavailable. Please try again later.',
            );
          }
        });
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.releaseGoogleButton?.();
    this.googleSessionSubscription?.unsubscribe();
  }

  handleGoogleCredential(idToken: string): void {
    if (this.destroyed) return;
    if (this.submitting() || !idToken) return;
    this.message.set('');
    this.error.set('');
    this.submitting.set(true);
    this.exchangeGoogleIdToken(idToken);
  }

  async startNativeGoogleSignIn(): Promise<void> {
    if (this.destroyed || this.submitting() || !this.isAndroidNative) return;
    this.message.set('');
    this.error.set('');
    this.submitting.set(true);
    try {
      const idToken = await this.nativeGoogleSignIn.signIn();
      if (this.destroyed) return;
      this.exchangeGoogleIdToken(idToken);
    } catch (error: unknown) {
      if (this.destroyed) return;
      this.submitting.set(false);
      this.handleNativeGoogleError(error);
    }
  }

  private exchangeGoogleIdToken(idToken: string): void {
    this.googleSessionSubscription = this.auth.signInWithGoogle(idToken).subscribe({
      next: () => {
        if (this.destroyed) return;
        this.submitting.set(false);
        this.navigateToWorkspace();
      },
      error: (error: unknown) => {
        if (!this.destroyed) this.handleGoogleError(error);
      },
    });
  }

  submit(): void {
    this.message.set('');
    this.error.set('');
    if (this.isRegister() && this.password() !== this.confirmPassword()) {
      this.error.set('Your passwords do not match. Please check both fields.');
      return;
    }
    this.submitting.set(true);
    if (this.isRegister()) {
      this.auth.register({
        email: this.email().trim(), password: this.password(), fullName: this.name().trim(),
        ...(this.phone().trim() ? { phone: this.phone().trim() } : {}),
      }).subscribe({
        next: () => {
          this.submitting.set(false);
          void this.router.navigate(['/login'], { state: { registrationSuccess: true } });
        },
        error: (error: unknown) => this.handleError(error),
      });
      return;
    }
    this.auth.login({ email: this.email().trim(), password: this.password() }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.navigateToWorkspace();
      },
      error: (error: unknown) => this.handleError(error),
    });
  }

  private navigateToWorkspace(): void {
    const pendingRedirect = sessionStorage.getItem(PENDING_AUTH_REDIRECT_KEY);
    if (pendingRedirect?.startsWith('/') && !pendingRedirect.startsWith('//')) {
      sessionStorage.removeItem(PENDING_AUTH_REDIRECT_KEY);
      void this.router.navigateByUrl(pendingRedirect);
      return;
    }
    const role = this.auth.user()?.role;
    const path = role === 'admin' ? '/admin' : role === 'merchant' ? '/merchant/dashboard' : role === 'courier' ? '/courier/available' : '/home';
    void this.router.navigate([path]);
  }

  private handleError(error: unknown): void {
    this.submitting.set(false);
    if (!(error instanceof HttpErrorResponse)) {
      this.error.set('Unable to reach Late Plate. Check your connection and try again.');
      return;
    }
    const serverMessage = typeof error.error?.message === 'string' ? error.error.message : '';
    const messageByStatus: Record<number, string> = {
      400: serverMessage || 'Please check the information you entered and try again.',
      401: 'Incorrect email or password. Please try again.',
      403: 'You do not have permission to do that.',
      409: 'An account with this email already exists. Try logging in instead.',
    };
    this.error.set(messageByStatus[error.status] || serverMessage || 'Something went wrong. Please try again.');
  }

  private handleGoogleError(error: unknown): void {
    this.submitting.set(false);
    if (!(error instanceof HttpErrorResponse)) {
      this.error.set('Unable to reach Late Plate. Check your connection and try again.');
      return;
    }

    const messageByStatus: Record<number, string> = {
      0: 'Unable to reach Late Plate. Check your connection and try again.',
      401: 'Google could not verify this sign-in. Please try again.',
      409: 'An account already uses this email. Sign in with your existing method before linking Google.',
      503: 'Google sign-in is not configured on the service yet. Please try again later.',
    };
    this.error.set(
      messageByStatus[error.status] ||
        (error.status >= 500
          ? 'Google sign-in is temporarily unavailable. Please try again.'
          : 'Google sign-in failed. Please try again.'),
    );
  }

  private handleNativeGoogleError(error: unknown): void {
    if (!(error instanceof NativeGoogleSignInError)) {
      this.error.set('Google sign-in is temporarily unavailable. Please try again.');
      return;
    }
    if (error.reason === 'cancelled') {
      this.message.set('Google sign-in was cancelled.');
      return;
    }
    const messageByReason: Record<Exclude<NativeGoogleSignInError['reason'], 'cancelled'>, string> = {
      'not-available': 'Google Play services or the Google sign-in provider is unavailable. Update Google Play services and try again.',
      'not-configured': 'Google sign-in is not configured for this app installation. Check the OAuth client and Android signing setup.',
      'invalid-response': 'Google did not return a valid sign-in token. Please try again.',
      failed: 'Google sign-in could not be completed. Please try again.',
    };
    this.error.set(messageByReason[error.reason]);
  }

  constructor() {
    if (!this.isRegister() && history.state?.registrationSuccess) {
      this.message.set('Your account was created. Log in to continue.');
    }
  }
}
