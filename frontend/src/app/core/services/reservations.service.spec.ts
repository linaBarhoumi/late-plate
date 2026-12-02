import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { Reservation } from '../../models/reservation.model';
import { CreateReservationResponse } from './reservations.service';
import { authInterceptor } from '../auth.interceptor';
import { AuthService } from './auth.service';
import { ReservationsService } from './reservations.service';

describe('ReservationsService', () => {
  const reservation: CreateReservationResponse = {
    id: 'reservation-1', quantity: 2, unitPrice: 5, totalPrice: 10,
    paymentMethod: 'cash', deliveryFee: 0, amountToPay: 10,
    status: 'PENDING', fulfillmentType: 'pickup', createdAt: '2026-07-01T10:00:00.000Z',
    payment: { method: 'cash', status: 'pending', amount: 10, paidAt: null }, delivery: null,
    client: { id: 'client-1', fullName: 'A Client' },
    offer: {
      id: 'offer-1', title: 'Rescue bag', pickupStart: '2026-07-01T17:00:00.000Z',
      pickupEnd: '2026-07-01T19:00:00.000Z', shop: { id: 'shop-1', name: 'Local Shop' },
    },
  };
  let service: ReservationsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { token: 'test-token' } },
      ],
    });
    service = TestBed.inject(ReservationsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the authenticated user reservation list', () => {
    let result: Reservation[] | undefined;
    service.loadReservations().subscribe((items) => (result = items));
    const request = http.expectOne(`${environment.apiUrl}/reservations`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush([reservation]);
    expect(result).toEqual([reservation]);
    expect(result?.[0].fulfillmentType).toBe('pickup');
    expect(result?.[0].payment?.amount).toBe(10);
    expect(result?.[0].delivery).toBeNull();
  });

  it('loads a reservation detail with payment and delivery response structures', () => {
    let result: Reservation | undefined;
    service.getReservation('reservation-1').subscribe((item) => (result = item));
    const request = http.expectOne(`${environment.apiUrl}/reservations/reservation-1`);
    expect(request.request.method).toBe('GET');
    request.flush({ ...reservation, fulfillmentType: 'delivery', delivery: { status: 'requested', address: '12 Main St', fee: 1.25 } });
    expect(result?.payment).toEqual(reservation.payment);
    expect(result?.delivery).toEqual({ status: 'requested', address: '12 Main St', fee: 1.25 });
  });

  it('retrieves the backend generated pickup QR for the requested reservation', () => {
    let result: { reservationId: string; qrCodeDataUrl: string; format: 'image/png' } | undefined;
    const reservationId = '7f8b2a2e-8c40-4b4b-b2a8-67ed3120d43b';
    service.getPickupQrCode(reservationId).subscribe((response) => (result = response));
    const request = http.expectOne(`${environment.apiUrl}/reservations/${reservationId}/qrcode`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush({ reservationId, qrCodeDataUrl: 'data:image/png;base64,encoded-image', format: 'image/png' });
    expect(result).toEqual({ reservationId, qrCodeDataUrl: 'data:image/png;base64,encoded-image', format: 'image/png' });
  });

  it('sends the checkout payload and reads the calculated response amount', () => {
    let result: CreateReservationResponse | undefined;
    const payload = { offerId: 'offer-1', quantity: 2, fulfillmentType: 'delivery' as const, paymentMethod: 'card' as const, deliveryAddress: '12 Main St' };
    service.create(payload).subscribe((created) => (result = created));
    const request = http.expectOne(`${environment.apiUrl}/reservations`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush({ ...reservation, deliveryFee: 1.25, amountToPay: 11.25 });
    expect(result?.totalPrice).toBe(10);
    expect(result?.deliveryFee).toBe(1.25);
    expect(result?.amountToPay).toBe(11.25);
  });

  it('cancels through the supported reservation endpoint', () => {
    service.cancel('reservation/1').subscribe();
    const request = http.expectOne(`${environment.apiUrl}/reservations/reservation%2F1`);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush(null);
  });
});
