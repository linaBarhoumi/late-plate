import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { MerchantDashboard } from '../../models/merchant-dashboard.model';
import { MerchantService } from './merchant.service';

describe('MerchantService offers', () => {
  let service: MerchantService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(MerchantService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('loads all statuses across merchant shops from GET /offers/mine', () => {
    service.getMyOffers().subscribe();
    const request = http.expectOne(`${environment.apiUrl}/offers/mine`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys()).toEqual([]);
    request.flush([]);
  });

  it('uses the backend status query when a single status is selected', () => {
    service.getMyOffers('sold_out').subscribe();
    const request = http.expectOne((req) => req.url === `${environment.apiUrl}/offers/mine`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('status')).toBe('sold_out');
    request.flush([]);
  });

  it('loads dashboard metrics from GET /merchant/dashboard', () => {
    const response: MerchantDashboard = {
      activeOffers: 6,
      pendingReservations: 3,
      confirmedReservations: 4,
      completedReservations: 12,
      unitsSaved: 19,
      revenue: 125.375,
    };
    service.getDashboard().subscribe((dashboard) => expect(dashboard).toEqual(response));
    const request = http.expectOne(`${environment.apiUrl}/merchant/dashboard`);
    expect(request.request.method).toBe('GET');
    request.flush(response);
  });

  it('emits a dashboard refresh after an offer is created successfully', () => {
    const refresh = vi.fn();
    service.dashboardRefresh$.subscribe(refresh);
    service
      .createOffer({
        shopId: 'shop-1',
        type: 'product',
        title: 'Fresh bread',
        discountedPrice: 2,
        originalPrice: 4,
        quantityAvailable: 5,
        pickupStart: '2026-12-01T17:00:00Z',
        pickupEnd: '2026-12-01T19:00:00Z',
      })
      .subscribe();

    const request = http.expectOne(`${environment.apiUrl}/offers`);
    expect(request.request.method).toBe('POST');
    request.flush({});
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('emits a dashboard refresh after a reservation status change succeeds', () => {
    const refresh = vi.fn();
    service.dashboardRefresh$.subscribe(refresh);
    service.updateReservationStatus('reservation-1', 'CONFIRMED').subscribe();

    const request = http.expectOne(`${environment.apiUrl}/reservations/reservation-1/status`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ status: 'CONFIRMED' });
    request.flush({});
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('validates a pickup QR with the backend token contract', () => {
    const refresh = vi.fn();
    service.dashboardRefresh$.subscribe(refresh);
    const qrToken = 'uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo';
    service.validatePickupQrCode(qrToken).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/reservations/validate-qrcode`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ qrToken });
    request.flush({ id: 'reservation-1', status: 'COMPLETED', fulfillmentType: 'pickup' });
    expect(refresh).toHaveBeenCalledOnce();
  });
});
