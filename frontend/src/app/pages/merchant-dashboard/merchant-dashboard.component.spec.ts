import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MerchantService } from '../../core/services/merchant.service';
import { Reservation } from '../../models/reservation.model';
import { Shop } from '../../models/shop.model';
import { MerchantDashboardComponent } from './merchant-dashboard.component';

const shop: Shop = {
  id: 'shop-1', name: 'Green Bakery', description: null, category: 'Bakery', address: '1 Market Street',
  imageUrl: null, latitude: null, longitude: null, ownerId: 'merchant-1', createdAt: '2026-01-01T00:00:00Z',
};
const reservation: Reservation = {
  id: 'reservation-1', quantity: 2, unitPrice: 4, totalPrice: 8, status: 'PENDING', createdAt: '2026-02-01T10:00:00Z',
  client: { id: 'client-1', fullName: 'A Client' },
  offer: { id: 'offer-1', title: 'Surprise bag', pickupStart: '2026-02-01T17:00:00Z', pickupEnd: '2026-02-01T19:00:00Z', shop: { id: 'shop-1', name: 'Green Bakery' } },
};

describe('MerchantDashboardComponent', () => {
  let fixture: ComponentFixture<MerchantDashboardComponent>;
  let merchant: { getMyShops: ReturnType<typeof vi.fn>; getIncomingReservations: ReturnType<typeof vi.fn> };

  function create(): void {
    TestBed.configureTestingModule({
      imports: [MerchantDashboardComponent],
      providers: [provideRouter([]), { provide: MerchantService, useValue: merchant }],
    });
    fixture = TestBed.createComponent(MerchantDashboardComponent);
    fixture.detectChanges();
  }

  it('shows loading state while the API requests are pending', () => {
    const shops = new Subject<Shop[]>();
    const reservations = new Subject<Reservation[]>();
    merchant = { getMyShops: vi.fn(() => shops), getIncomingReservations: vi.fn(() => reservations) };
    create();
    expect(fixture.nativeElement.textContent).toContain('Loading your merchant dashboard');
  });

  it('shows real shop, incoming and completed reservation data', () => {
    merchant = { getMyShops: vi.fn(() => of([shop])), getIncomingReservations: vi.fn(() => of([reservation, { ...reservation, id: 'done', status: 'COMPLETED' }])) };
    create();
    expect(fixture.nativeElement.textContent).toContain('Welcome, Green Bakery');
    expect(fixture.nativeElement.textContent).toContain('Recent reservations');
    expect(fixture.nativeElement.textContent).toContain('A Client');
    expect(fixture.componentInstance.incomingCount()).toBe(1);
    expect(fixture.componentInstance.completedCount()).toBe(1);
  });

  it('shows empty activity and the no-shop state when the merchant has no data', () => {
    merchant = { getMyShops: vi.fn(() => of([])), getIncomingReservations: vi.fn(() => of([])) };
    create();
    expect(fixture.nativeElement.textContent).toContain('Your shop isn’t linked yet');
    expect(fixture.nativeElement.textContent).toContain('No reservations yet');
    expect(fixture.componentInstance.shop()).toBeNull();
  });

  it('shows a retryable error when a dashboard request fails', () => {
    merchant = { getMyShops: vi.fn(() => throwError(() => new Error('offline'))), getIncomingReservations: vi.fn(() => of([])) };
    create();
    expect(fixture.nativeElement.textContent).toContain('We couldn’t load your dashboard');
    expect(fixture.nativeElement.querySelector('button').textContent).toContain('Try again');
  });
});
