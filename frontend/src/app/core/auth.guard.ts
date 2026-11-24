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
    return auth.restoreSession().pipe(map((user) => user && roles.includes(user.role) ? true : router.createUrlTree([user ? '/home' : '/login'])));
  };
}
