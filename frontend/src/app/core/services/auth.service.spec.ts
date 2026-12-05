import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { FavoritesService } from './favorites.service';
import { AuthUser } from '../models/auth.model';
import { environment } from '../../../environments/environment';
import { NotificationPushService } from './notification-push.service';

const user = (id: string): AuthUser => ({
  id,
  email: `${id}@example.test`,
  fullName: 'Late Plate User',
  phone: null,
  role: 'client',
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('AuthService favorites synchronization', () => {
  let service: AuthService;
  let httpTesting: HttpTestingController;
  let clearCache: ReturnType<typeof vi.fn>;
  let authenticatePush: ReturnType<typeof vi.fn>;
  let signOutPush: ReturnType<typeof vi.fn>;
  let preparePush: ReturnType<typeof vi.fn>;
  let markPushReady: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.removeItem('late-plate.access-token');
    clearCache = vi.fn();
    authenticatePush = vi.fn().mockResolvedValue(undefined);
    signOutPush = vi.fn();
    preparePush = vi.fn().mockResolvedValue(undefined);
    markPushReady = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: FavoritesService, useValue: { clearCache } },
        {
          provide: NotificationPushService,
          useValue: {
            authenticate: authenticatePush,
            signOut: signOutPush,
            prepareForStartup: preparePush,
            markSessionRestored: markPushReady,
          },
        },
      ],
    });
    service = TestBed.inject(AuthService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.removeItem('late-plate.access-token');
  });

  function loginAs(id: string): void {
    service.login({ email: `${id}@example.test`, password: 'not-logged-or-stored' }).subscribe();
    httpTesting.expectOne(`${environment.apiUrl}/auth/login`).flush({ accessToken: `token-${id}`, user: user(id) });
  }

  it('clears favorites when logging out', () => {
    loginAs('client-a');
    clearCache.mockClear();
    service.logout(false);
    expect(clearCache).toHaveBeenCalledOnce();
    expect(signOutPush).toHaveBeenCalledWith('client-a', 'token-client-a');
    expect(service.user()).toBeNull();
  });

  it('clears favorites when the authenticated account changes', () => {
    loginAs('client-a');
    clearCache.mockClear();
    loginAs('client-b');
    expect(clearCache).toHaveBeenCalledOnce();
    expect(service.user()?.id).toBe('client-b');
    expect(authenticatePush).toHaveBeenLastCalledWith('client-b', 'token-client-b', true);
  });

  it('keeps the same account cache on another login for that account', () => {
    loginAs('client-a');
    clearCache.mockClear();
    loginAs('client-a');
    expect(clearCache).not.toHaveBeenCalled();
  });

  it('registers push after login with the authenticated access token', () => {
    loginAs('client-a');
    expect(authenticatePush).toHaveBeenCalledWith('client-a', 'token-client-a', true);
  });

  it('sends only the Google ID token and stores the normal authenticated session', () => {
    service.signInWithGoogle('opaque-google-id-token').subscribe();
    const request = httpTesting.expectOne(`${environment.apiUrl}/auth/google`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ idToken: 'opaque-google-id-token' });
    request.flush({ accessToken: 'google-jwt', user: user('google-client') });

    expect(localStorage.getItem('late-plate.access-token')).toBe('google-jwt');
    expect(service.user()?.id).toBe('google-client');
    expect(authenticatePush).toHaveBeenCalledWith(
      'google-client',
      'google-jwt',
      true,
    );
  });

  it('clears favorites when session restoration resolves to another account', async () => {
    loginAs('client-a');
    clearCache.mockClear();
    localStorage.setItem('late-plate.access-token', 'token-client-b');
    service.restoreSession().subscribe();
    let request: ReturnType<HttpTestingController['match']>[number] | undefined;
    await vi.waitFor(() => {
      const matches = httpTesting.match(`${environment.apiUrl}/auth/me`);
      if (!matches.length) throw new Error('waiting for session request');
      request = matches[0];
    });
    request!.flush(user('client-b'));
    await vi.waitFor(() => expect(markPushReady).toHaveBeenCalledOnce());
    expect(clearCache).toHaveBeenCalledOnce();
    expect(service.user()?.id).toBe('client-b');
    expect(authenticatePush).toHaveBeenLastCalledWith('client-b', 'token-client-b', false);
  });
});
