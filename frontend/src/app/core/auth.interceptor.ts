import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './services/auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const apiBase = environment.apiUrl.replace(/\/$/, '');
  const isApiRequest = request.url.startsWith(apiBase);
  const token = isApiRequest ? auth.token : null;
  const authorizedRequest = token
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : request;

  return next(authorizedRequest).pipe(
    catchError((error: unknown) => {
      if (isApiRequest && error instanceof HttpErrorResponse && error.status === 401 && token && auth.token === token) {
        auth.clearSession();
        if (!router.url.startsWith('/login')) void router.navigate(['/login']);
      }
      return throwError(() => error);
    }),
  );
};
