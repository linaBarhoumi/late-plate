import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { FavoritesService } from './favorites.service';
import { AuthUser } from '../models/auth.model';
import { environment } from '../../../environments/environment';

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

  beforeEach(() => {
    localStorage.removeItem('late-plate.access-token');
    clearCache = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: FavoritesService, useValue: { clearCache } },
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
    expect(service.user()).toBeNull();
  });

  it('clears favorites when the authenticated account changes', () => {
    loginAs('client-a');
    clearCache.mockClear();
    loginAs('client-b');
    expect(clearCache).toHaveBeenCalledOnce();
    expect(service.user()?.id).toBe('client-b');
  });

  it('keeps the same account cache on another login for that account', () => {
    loginAs('client-a');
    clearCache.mockClear();
    loginAs('client-a');
    expect(clearCache).not.toHaveBeenCalled();
  });

  it('clears favorites when session restoration resolves to another account', () => {
    loginAs('client-a');
    clearCache.mockClear();
    localStorage.setItem('late-plate.access-token', 'token-client-b');
    service.restoreSession().subscribe();
    httpTesting.expectOne(`${environment.apiUrl}/auth/me`).flush(user('client-b'));
    expect(clearCache).toHaveBeenCalledOnce();
    expect(service.user()?.id).toBe('client-b');
  });
});
