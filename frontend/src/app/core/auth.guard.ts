import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './services/auth.service';
import { UserRole } from './models/auth.model';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.restoreSession().pipe(map((user) => user ? true : router.createUrlTree(['/login'])));
};

export function roleGuard(roles: UserRole[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    return auth.restoreSession().pipe(map((user) => {
      if (!user) return router.createUrlTree(['/login']);
      if (roles.includes(user.role)) return true;
      const destinations: Record<UserRole, string> = {
        admin: '/admin', merchant: '/merchant/dashboard', courier: '/courier/available', client: '/home',
      };
      return router.createUrlTree([destinations[user.role]]);
    }));
  };
}
