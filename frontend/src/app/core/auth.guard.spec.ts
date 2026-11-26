import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { firstValueFrom, Observable, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { AuthService } from './services/auth.service';
import { roleGuard } from './auth.guard';
import { routes } from '../app.routes';

describe('roleGuard', () => {
  it('keeps the My Offers route under the merchant-only parent guard', () => {
    const merchantRoute = routes.find((route) => route.path === 'merchant');
    expect(merchantRoute?.canActivate).toHaveLength(1);
    expect(merchantRoute?.children?.some((route) => route.path === 'offers')).toBe(true);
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
});
