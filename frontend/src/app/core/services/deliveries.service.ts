import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Delivery } from '../../models/delivery.model';

@Injectable({ providedIn: 'root' })
export class DeliveriesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl.replace(/\/$/, '')}/deliveries`;
  private readonly mineRefreshSubject = new Subject<void>();
  readonly mineRefresh$ = this.mineRefreshSubject.asObservable();

  getAvailable(): Observable<Delivery[]> {
    return this.http.get<Delivery[]>(`${this.apiUrl}/available`);
  }

  getMine(): Observable<Delivery[]> {
    return this.http.get<Delivery[]>(`${this.apiUrl}/mine`);
  }

  accept(deliveryId: string): Observable<Delivery> {
    return this.http.patch<Delivery>(`${this.apiUrl}/${encodeURIComponent(deliveryId)}/accept`, {});
  }

  pickup(deliveryId: string): Observable<Delivery> {
    return this.http.patch<Delivery>(`${this.apiUrl}/${encodeURIComponent(deliveryId)}/pickup`, {});
  }

  deliver(deliveryId: string): Observable<Delivery> {
    return this.http.patch<Delivery>(`${this.apiUrl}/${encodeURIComponent(deliveryId)}/deliver`, {});
  }

  notifyMineChanged(): void {
    this.mineRefreshSubject.next();
  }
}
