import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AdminPage<T> { items: T[]; total: number; page: number; limit: number; }
export interface AdminUserRow { id: string; email: string; fullName: string; phone: string | null; role: string; isActive: boolean; createdAt: string; }

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/admin`;

  dashboard() { return this.withTimeout(this.http.get<any>(`${this.base}/dashboard`)); }
  users(filters: Record<string, string | number | boolean>) { return this.withTimeout(this.http.get<AdminPage<AdminUserRow>>(`${this.base}/users`, { params: this.params(filters) })); }
  shops(filters: Record<string, string | number>) {
    return this.withTimeout(this.http.get<AdminPage<any>>(`${this.base}/shops`, {
      params: this.params(filters),
      // The admin list is sensitive and must be fetched with a fresh response.
      headers: new HttpHeaders({ 'Cache-Control': 'no-cache, no-store' }),
    }));
  }
  offers(filters: Record<string, string | number>) { return this.withTimeout(this.http.get<AdminPage<any>>(`${this.base}/offers`, { params: this.params(filters) })); }
  reservations(filters: Record<string, string | number>) { return this.withTimeout(this.http.get<AdminPage<any>>(`${this.base}/reservations`, { params: this.params(filters) })); }
  setUserActive(id: string, isActive: boolean) { return this.http.patch<AdminUserRow>(`${this.base}/users/${id}/status`, { isActive }); }
  cancelOffer(id: string) { return this.http.patch(`${this.base}/offers/${id}/cancel`, {}); }
  cancelReservation(id: string) { return this.http.delete<void>(`${this.base}/reservations/${id}`); }
  private params(filters: Record<string, string | number | boolean>): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) if (value !== '' && value !== undefined && value !== null) params = params.set(key, String(value));
    return params;
  }
  private withTimeout<T>(request: Observable<T>): Observable<T> { return request.pipe(timeout(20_000)); }
}
