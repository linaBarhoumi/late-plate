import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { GoogleIdentityService } from '../../core/services/google-identity.service';
import {
  NativeGoogleSignInError,
  NativeGoogleSignInService,
} from '../../core/services/native-google-sign-in.service';
import { AuthPageComponent } from './auth-page.component';

describe('AuthPageComponent native Google sign-in', () => {
  let fixture: ComponentFixture<AuthPageComponent>;
  let router: Router;
  let auth: { signInWithGoogle: ReturnType<typeof vi.fn>; user: () => { role: 'client' } };
  let nativeGoogle: { signIn: ReturnType<typeof vi.fn> };
  let renderWebButton: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    auth = { signInWithGoogle: vi.fn().mockReturnValue(of({})), user: () => ({ role: 'client' }) };
    nativeGoogle = { signIn: vi.fn().mockResolvedValue('native-id-token') };
    renderWebButton = vi.fn();

    await TestBed.configureTestingModule({
      imports: [AuthPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { parent: { data: { mode: 'login' } } } },
        },
        { provide: AuthService, useValue: auth },
        { provide: NativeGoogleSignInService, useValue: nativeGoogle },
        {
          provide: GoogleIdentityService,
          useValue: { renderButton: renderWebButton },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AuthPageComponent);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  it('uses the native plugin, exchanges its ID token and prevents duplicate attempts', async () => {
    const response = new Subject<unknown>();
    auth.signInWithGoogle.mockReturnValue(response);
    const component = fixture.componentInstance;
    const signIn = component.startNativeGoogleSignIn();
    const duplicate = component.startNativeGoogleSignIn();

    expect(component.submitting()).toBe(true);
    expect(nativeGoogle.signIn).toHaveBeenCalledOnce();
    await Promise.all([signIn, duplicate]);
    expect(auth.signInWithGoogle).toHaveBeenCalledWith('native-id-token');
    expect(renderWebButton).not.toHaveBeenCalled();

    response.next({});
    expect(component.submitting()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/home']);
  });

  it('shows cancellation as an informational state', async () => {
    nativeGoogle.signIn.mockRejectedValue(new NativeGoogleSignInError('cancelled'));
    const component = fixture.componentInstance;

    await component.startNativeGoogleSignIn();

    expect(component.submitting()).toBe(false);
    expect(component.message()).toContain('cancelled');
    expect(component.error()).toBe('');
  });

  it('explains unavailable Google Play services', async () => {
    nativeGoogle.signIn.mockRejectedValue(new NativeGoogleSignInError('not-available'));
    const component = fixture.componentInstance;

    await component.startNativeGoogleSignIn();

    expect(component.error()).toContain('Google Play services');
  });

  it('handles backend audience and token errors through the shared exchange', async () => {
    auth.signInWithGoogle.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    const component = fixture.componentInstance;

    await component.startNativeGoogleSignIn();

    expect(component.submitting()).toBe(false);
    expect(component.error()).toContain('not configured on the service');
  });
});
