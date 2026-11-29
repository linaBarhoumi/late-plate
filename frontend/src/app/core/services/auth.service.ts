import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthUser, LoginRequest, LoginResponse, RegisterRequest } from '../models/auth.model';
import { FavoritesService } from './favorites.service';

const TOKEN_KEY = 'late-plate.access-token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly favorites = inject(FavoritesService);
  private readonly apiUrl = `${environment.apiUrl.replace(/\/$/, '')}/auth`;
  private readonly usersApiUrl = `${environment.apiUrl.replace(/\/$/, '')}/users`;
  private readonly currentUserSignal = signal<AuthUser | null>(null);
  private restoreRequest?: Observable<AuthUser | null>;
  readonly user = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUserSignal() !== null);

  get token(): string | null {
    return this.readToken();
  }

  register(request: RegisterRequest): Observable<AuthUser> {
    return this.http.post<AuthUser>(`${this.apiUrl}/register`, request);
  }

  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.apiUrl}/login`, request).pipe(
      tap(({ accessToken, user }) => {
        this.syncUser(user);
        localStorage.setItem(TOKEN_KEY, accessToken);
      }),
    );
  }

  restoreSession(): Observable<AuthUser | null> {
    if (!this.readToken()) return of(null);
    if (!this.restoreRequest) {
      this.restoreRequest = this.http.get<AuthUser>(`${this.apiUrl}/me`).pipe(
        tap((user) => this.syncUser(user)),
        catchError(() => {
          this.clearSession();
          return of(null);
        }),
        finalize(() => (this.restoreRequest = undefined)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.restoreRequest;
  }

  updateProfile(request: UpdateProfileRequest): Observable<AuthUser> {
    return this.http.patch<AuthUser>(`${this.usersApiUrl}/me`, request).pipe(
      tap((user) => this.currentUserSignal.set(user)),
    );
  }

  changePassword(request: ChangePasswordRequest): Observable<void> {
    return this.http.patch<void>(`${this.usersApiUrl}/me/password`, request);
  }

  logout(redirect = true): void {
    this.clearSession();
    if (redirect) void this.router.navigate(['/login']);
  }

  clearSession(): void {
    localStorage.removeItem(TOKEN_KEY);
    this.currentUserSignal.set(null);
    this.favorites.clearCache();
  }

  private syncUser(user: AuthUser): void {
    if (this.currentUserSignal()?.id !== user.id) this.favorites.clearCache();
    this.currentUserSignal.set(user);
  }

  private readToken(): string | null {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(TOKEN_KEY);
  }
}

export interface UpdateProfileRequest {
  fullName?: string;
  phone?: string | null;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
