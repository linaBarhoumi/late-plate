import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Reservation } from '../../models/reservation.model';
import { Shop } from '../../models/shop.model';
import { OfferDetail } from '../../models/offer-detail.model';
import { MerchantOffer, MerchantOfferStatus } from '../../models/merchant-offer.model';
import { MerchantDashboard } from '../../models/merchant-dashboard.model';

@Injectable({ providedIn: 'root' })
export class MerchantService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl.replace(/\/$/, '');
  private readonly dashboardRefreshSubject = new Subject<void>();
  readonly dashboardRefresh$ = this.dashboardRefreshSubject.asObservable();

  getDashboard(): Observable<MerchantDashboard> {
    return this.http.get<MerchantDashboard>(`${this.apiUrl}/merchant/dashboard`);
  }

  getMyShops(): Observable<Shop[]> {
    return this.http.get<Shop[]>(`${this.apiUrl}/shops/mine`);
  }

  createShop(request: CreateShopRequest): Observable<Shop> {
    return this.http.post<Shop>(`${this.apiUrl}/shops`, request);
  }

  updateShop(shopId: string, request: UpdateShopRequest): Observable<Shop> {
    return this.http.patch<Shop>(`${this.apiUrl}/shops/${encodeURIComponent(shopId)}`, request);
  }

  createOffer(request: CreateOfferRequest): Observable<OfferDetail> {
    return this.http
      .post<OfferDetail>(`${this.apiUrl}/offers`, request)
      .pipe(tap(() => this.dashboardRefreshSubject.next()));
  }

  getMyOffers(status?: MerchantOfferStatus): Observable<MerchantOffer[]> {
    return this.http.get<MerchantOffer[]>(`${this.apiUrl}/offers/mine`, {
      params: status ? { status } : {},
    });
  }

  updateOffer(offerId: string, request: UpdateOfferRequest): Observable<OfferDetail> {
    return this.http.patch<OfferDetail>(`${this.apiUrl}/offers/${encodeURIComponent(offerId)}`, request);
  }

  cancelOffer(offerId: string): Observable<OfferDetail> {
    return this.http.patch<OfferDetail>(`${this.apiUrl}/offers/${encodeURIComponent(offerId)}/cancel`, {});
  }

  getIncomingReservations(): Observable<Reservation[]> {
    // The backend scopes this endpoint to the authenticated merchant's shop owner.
    return this.http.get<Reservation[]>(`${this.apiUrl}/reservations`);
  }

  updateReservationStatus(reservationId: string, status: Reservation['status']): Observable<Reservation> {
    return this.http
      .patch<Reservation>(`${this.apiUrl}/reservations/${encodeURIComponent(reservationId)}/status`, { status })
      .pipe(tap(() => this.dashboardRefreshSubject.next()));
  }

  validatePickupQrCode(qrToken: string): Observable<Reservation> {
    return this.http
      .post<Reservation>(`${this.apiUrl}/reservations/validate-qrcode`, { qrToken })
      .pipe(tap(() => this.dashboardRefreshSubject.next()));
  }
}

export interface CreateShopRequest {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  description?: string | null;
  category?: string | null;
  imageUrl?: string | null;
}

export interface UpdateShopRequest {
  name?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  description?: string | null;
  category?: string | null;
  imageUrl?: string | null;
}

export type OfferType = 'surprise_basket' | 'product';

export interface CreateOfferRequest {
  shopId: string;
  type: OfferType;
  title: string;
  description?: string | null;
  discountedPrice: number;
  originalPrice: number;
  quantityAvailable: number;
  pickupStart: string;
  pickupEnd: string;
  diet?: string | null;
  imageUrl?: string | null;
}

export type UpdateOfferRequest = Partial<Omit<CreateOfferRequest, 'shopId'>>;
