import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Reservation } from '../../models/reservation.model';

export interface CreateReservationRequest {
  offerId: string;
  quantity: number;
  fulfillmentType: 'pickup' | 'delivery';
  paymentMethod: 'cash' | 'card';
  redeemPoints?: boolean;
  deliveryAddress?: string;
}

export interface CreateReservationResponse extends Reservation {
  paymentMethod: 'cash' | 'card';
  deliveryFee: number;
  amountToPay: number;
  loyaltyDiscountTnd?: number;
}

export interface PickupQrCodeResponse {
  reservationId: string;
  qrCodeDataUrl: string;
  format: 'image/png';
}

@Injectable({ providedIn: 'root' })
export class ReservationsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl.replace(/\/$/, '')}/reservations`;

  loadReservations(): Observable<Reservation[]> {
    return this.http.get<Reservation[]>(this.apiUrl);
  }

  getReservation(reservationId: string): Observable<Reservation> {
    return this.http.get<Reservation>(`${this.apiUrl}/${encodeURIComponent(reservationId)}`);
  }

  getPickupQrCode(reservationId: string): Observable<PickupQrCodeResponse> {
    return this.http.get<PickupQrCodeResponse>(`${this.apiUrl}/${encodeURIComponent(reservationId)}/qrcode`);
  }

  create(request: CreateReservationRequest): Observable<CreateReservationResponse> {
    return this.http.post<CreateReservationResponse>(this.apiUrl, request);
  }

  cancel(reservationId: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${encodeURIComponent(reservationId)}`);
  }
}
