import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { Reservation } from '../../models/reservation.model';
import { authInterceptor } from '../auth.interceptor';
import { AuthService } from './auth.service';
import { ReservationsService } from './reservations.service';

describe('ReservationsService', () => {
  const reservation: Reservation = {
    id: 'reservation-1', quantity: 2, unitPrice: 5, totalPrice: 10,
    status: 'PENDING', createdAt: '2026-07-01T10:00:00.000Z',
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
  });

  it('creates a reservation with the offer UUID and selected quantity', () => {
    let result: Reservation | undefined;
    service.create({ offerId: 'offer-1', quantity: 2 }).subscribe((created) => (result = created));
    const request = http.expectOne(`${environment.apiUrl}/reservations`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ offerId: 'offer-1', quantity: 2 });
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush(reservation);
    expect(result).toEqual(reservation);
  });

  it('cancels through the supported reservation endpoint', () => {
    service.cancel('reservation/1').subscribe();
    const request = http.expectOne(`${environment.apiUrl}/reservations/reservation%2F1`);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush(null);
  });
});
