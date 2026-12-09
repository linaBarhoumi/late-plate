import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './services/auth.service';
import { UserRole } from './models/auth.model';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.restoreSession().pipe(map((user) => user ? true : redirectToLogin(router)));
};

export function roleGuard(roles: UserRole[]): CanActivateFn {
  return (_route, state) => {
    const auth = inject(AuthService);
    const router = inject(Router);
    return auth.restoreSession().pipe(map((user) => {
      if (!user) return redirectToLogin(router, state.url);
      if (roles.includes(user.role)) return true;
      const destinations: Record<UserRole, string> = {
        admin: '/admin', merchant: '/merchant/dashboard', courier: '/courier/available', client: '/home',
      };
      return router.createUrlTree([destinations[user.role]]);
    }));
  };
}

export const PENDING_AUTH_REDIRECT_KEY = 'latePlate.pendingAuthRedirect';

function redirectToLogin(router: Router, returnUrl?: string): ReturnType<Router['createUrlTree']> {
  if (returnUrl?.startsWith('/') && !returnUrl.startsWith('//')) {
    sessionStorage.setItem(PENDING_AUTH_REDIRECT_KEY, returnUrl);
  }
  return router.createUrlTree(['/login']);
}
