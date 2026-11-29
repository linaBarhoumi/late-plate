import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { environment } from '../../environments/environment';
import { AuthService } from './services/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor session changes', () => {
  it('does not clear a newer account session for an older request 401', () => {
    let currentToken = 'old-account-token';
    const clearSession = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { get token() { return currentToken; }, clearSession } },
      ],
    });
    const http = TestBed.inject(HttpClient);
    const testing = TestBed.inject(HttpTestingController);
    http.get(`${environment.apiUrl}/favorites`).subscribe({ error: () => undefined });
    const request = testing.expectOne(`${environment.apiUrl}/favorites`);
    currentToken = 'new-account-token';
    request.flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(clearSession).not.toHaveBeenCalled();
    testing.verify();
  });
});
