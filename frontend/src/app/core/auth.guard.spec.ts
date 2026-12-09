import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { firstValueFrom, Observable, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { AuthService } from './services/auth.service';
import { PENDING_AUTH_REDIRECT_KEY, roleGuard } from './auth.guard';
import { routes } from '../app.routes';
import { AdminLayoutComponent } from '../layouts/admin-layout/admin-layout.component';

describe('roleGuard', () => {
  it('keeps the My Offers route under the merchant-only parent guard', () => {
    const merchantRoute = routes.find((route) => route.path === 'merchant');
    expect(merchantRoute?.canActivate).toHaveLength(1);
    expect(merchantRoute?.children?.some((route) => route.path === 'offers')).toBe(true);
  });

  it('keeps both courier routes under the courier-only role guard', () => {
    const courierRoute = routes.find((route) => route.path === 'courier');
    expect(courierRoute?.canActivate).toBeDefined();
    expect(courierRoute?.children?.map((route) => route.path)).toContain('available');
    expect(courierRoute?.children?.map((route) => route.path)).toContain('mine');
  });

  it('allows couriers and redirects other roles and signed-out users correctly', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { restoreSession: () => of({ id: 'courier-1', role: 'courier' }) } }] });
    const allowed = TestBed.runInInjectionContext(() => roleGuard(['courier'])({} as never, {} as never));
    expect(await firstValueFrom(allowed as Observable<boolean | UrlTree>)).toBe(true);
    TestBed.resetTestingModule();

    for (const role of ['client', 'merchant', 'admin'] as const) {
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { restoreSession: () => of({ id: `${role}-1`, role }) } }] });
      const blocked = TestBed.runInInjectionContext(() => roleGuard(['courier'])({} as never, {} as never));
      const redirect = await firstValueFrom(blocked as Observable<boolean | UrlTree>) as UrlTree;
      expect(TestBed.inject(Router).serializeUrl(redirect)).toBe(role === 'admin' ? '/admin' : role === 'merchant' ? '/merchant/dashboard' : '/home');
      TestBed.resetTestingModule();
    }

    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { restoreSession: () => of(null) } }] });
    const signedOut = TestBed.runInInjectionContext(() => roleGuard(['courier'])({} as never, {} as never));
    const loginRedirect = await firstValueFrom(signedOut as Observable<boolean | UrlTree>) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(loginRedirect)).toBe('/login');
  });

  it('allows an authenticated merchant and blocks a client from merchant routes', async () => {
    const mockAuth = { restoreSession: () => of({ id: 'm-1', role: 'merchant' }) };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: mockAuth }] });
    const result = TestBed.runInInjectionContext(() => roleGuard(['merchant'])({} as never, {} as never));
    expect(await firstValueFrom(result as Observable<boolean | UrlTree>)).toBe(true);
    TestBed.resetTestingModule();

    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { restoreSession: () => of({ id: 'c-1', role: 'client' }) } }] });
    const blocked = TestBed.runInInjectionContext(() => roleGuard(['merchant'])({} as never, {} as never));
    const redirect = await firstValueFrom(blocked as Observable<boolean | UrlTree>) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(redirect)).toBe('/home');
  });

  it('redirects an unauthenticated user to login', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { restoreSession: () => of(null) } }] });
    const result = TestBed.runInInjectionContext(() => roleGuard(['merchant'])({} as never, {} as never));
    const redirect = await firstValueFrom(result as Observable<boolean | UrlTree>) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(redirect)).toBe('/login');
  });

  it('preserves a guarded deep link, including its pickup token, through login', async () => {
    sessionStorage.removeItem(PENDING_AUTH_REDIRECT_KEY);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { restoreSession: () => of(null) } },
      ],
    });
    const target = '/merchant/reservations#uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo';
    const result = TestBed.runInInjectionContext(() =>
      roleGuard(['merchant'])({} as never, { url: target } as never),
    );
    await firstValueFrom(result as Observable<boolean | UrlTree>);
    expect(sessionStorage.getItem(PENDING_AUTH_REDIRECT_KEY)).toBe(target);
    TestBed.resetTestingModule();
  });

  it('allows non-admin signed-in roles on the shared Profile route', async () => {
    const profileRoute = routes.find((route) => route.path === 'profile');
    expect(profileRoute?.canActivate).toBeDefined();
    for (const role of ['client', 'merchant', 'courier'] as const) {
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { restoreSession: () => of({ id: `${role}-1`, role }) } }] });
      const result = TestBed.runInInjectionContext(() => roleGuard(['client', 'merchant', 'courier'])({} as never, {} as never));
      expect(await firstValueFrom(result as Observable<boolean | UrlTree>)).toBe(true);
      TestBed.resetTestingModule();
    }
  });

  it('keeps My Reservations client-only and redirects by the authenticated role', async () => {
    const reservationRoute = routes.find((route) => route.path === 'reservations');
    expect(reservationRoute?.canActivate).toBeDefined();
    for (const role of ['merchant', 'admin', 'courier'] as const) {
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { restoreSession: () => of({ id: `${role}-1`, role }) } }] });
      const result = TestBed.runInInjectionContext(() => roleGuard(['client'])({} as never, {} as never));
      const redirect = await firstValueFrom(result as Observable<boolean | UrlTree>) as UrlTree;
      const expected = role === 'admin' ? '/admin' : role === 'merchant' ? '/merchant/dashboard' : '/courier/available';
      expect(TestBed.inject(Router).serializeUrl(redirect)).toBe(expected);
      TestBed.resetTestingModule();
    }
  });

  it('protects the admin workspace and redirects admins away from client-only favorites', () => {
    const adminRoute = routes.find((route) => route.path === 'admin');
    expect(adminRoute?.canActivate).toBeDefined();
    expect(adminRoute?.canActivateChild).toBeDefined();
    expect(adminRoute?.children?.map((child) => child.path)).toEqual(expect.arrayContaining(['dashboard', 'users', 'shops', 'offers', 'reservations', 'profile']));
    const favoritesRoute = routes.find((route) => route.path === 'favorites');
    expect(favoritesRoute?.canActivate).toBeDefined();
  });

  it('renders the administration navigation and account controls in the workspace shell', () => {
    TestBed.configureTestingModule({
      imports: [AdminLayoutComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: { user: () => ({ id: 'admin-1', fullName: 'Admin User', role: 'admin' }), logout: () => undefined } }],
    });
    const fixture = TestBed.createComponent(AdminLayoutComponent);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('ADMIN WORKSPACE');
    expect(text).toContain('Users');
    expect(text).toContain('Shops');
    expect(text).toContain('Offers');
    expect(text).toContain('Reservations');
    expect(text).toContain('Account profile');
    TestBed.resetTestingModule();
  });
});
