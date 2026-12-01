import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { Delivery } from '../../models/delivery.model';
import { authInterceptor } from '../auth.interceptor';
import { AuthService } from './auth.service';
import { DeliveriesService } from './deliveries.service';

describe('DeliveriesService', () => {
  const delivery: Delivery = {
    id: 'delivery-1', status: 'requested', deliveryAddress: '12 Market St', deliveryFee: 1.25,
    reservationId: 'reservation-1', quantity: 2, offerTitle: 'Bakery box',
    pickupStart: '2026-12-01T16:00:00Z', pickupEnd: '2026-12-01T18:00:00Z',
    shopId: 'shop-1', shopName: 'Green Bakery', shopAddress: '2 Market St',
    paymentMethod: 'cash', amountToCollect: 11.25, clientName: null, clientPhone: null,
    createdAt: '2026-12-01T12:00:00Z', pickedUpAt: null, deliveredAt: null,
  };
  let service: DeliveriesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(), provideRouter([]),
      { provide: AuthService, useValue: { token: 'courier-token' } },
    ] });
    service = TestBed.inject(DeliveriesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('loads available deliveries from the exact endpoint with auth and preserves private null fields', () => {
    let result: Delivery[] | undefined;
    service.getAvailable().subscribe((items) => result = items);
    const req = http.expectOne(`${environment.apiUrl}/deliveries/available`);
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('Authorization')).toBe('Bearer courier-token');
    req.flush([delivery]);
    expect(result?.[0].clientName).toBeNull();
    expect(result?.[0].clientPhone).toBeNull();
    expect(result?.[0].amountToCollect).toBe(11.25);
  });

  it('loads the courier-owned deliveries endpoint', () => {
    let result: Delivery[] | undefined;
    service.getMine().subscribe((items) => result = items);
    const req = http.expectOne(`${environment.apiUrl}/deliveries/mine`);
    expect(req.request.method).toBe('GET');
    req.flush([{ ...delivery, status: 'assigned', clientName: 'Customer', clientPhone: '+216 20 000 000' }]);
    expect(result?.[0].clientName).toBe('Customer');
  });

  it.each([
    ['accept', (id: string) => service.accept(id), 'accept'],
    ['pickup', (id: string) => service.pickup(id), 'pickup'],
    ['deliver', (id: string) => service.deliver(id), 'deliver'],
  ] as const)('PATCHes the %s action endpoint', (_action, invoke, endpoint) => {
    invoke('delivery-1').subscribe();
    const req = http.expectOne(`${environment.apiUrl}/deliveries/delivery-1/${endpoint}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({});
    req.flush(delivery);
  });
});
