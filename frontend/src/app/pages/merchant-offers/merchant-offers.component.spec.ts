import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MerchantService } from '../../core/services/merchant.service';
import { OfferDetail } from '../../models/offer-detail.model';
import { Reservation } from '../../models/reservation.model';
import { Shop } from '../../models/shop.model';
import { MerchantOffersComponent } from './merchant-offers.component';

function localDateTime(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const shop: Shop = {
  id: 'shop-1', name: 'Green Bakery', description: null, category: 'Bakery', address: '1 Market Street',
  imageUrl: null, latitude: 36.8, longitude: 10.18, ownerId: 'merchant-1', createdAt: '2026-01-01T00:00:00Z',
};

function offer(overrides: Partial<OfferDetail> = {}): OfferDetail {
  const start = new Date(Date.now() + 60 * 60_000);
  const end = new Date(Date.now() + 2 * 60 * 60_000);
  return {
    id: 'offer-1', type: 'surprise_basket', title: 'Evening bread bag', description: 'Fresh baked goods',
    price: 4.5, originalPrice: 10, quantityAvailable: 5, pickupTime: 'Today',
    pickupStart: start.toISOString(), pickupEnd: end.toISOString(), diet: null, imageUrl: null,
    status: 'active', isAvailable: true, createdAt: new Date().toISOString(),
    shop: { id: shop.id, name: shop.name, description: null, category: shop.category, address: shop.address, imageUrl: null, latitude: shop.latitude, longitude: shop.longitude },
    ...overrides,
  };
}

function reservation(id: string, status: Reservation['status'], quantity: number): Reservation {
  const item = offer();
  return {
    id, quantity, unitPrice: 4.5, totalPrice: quantity * 4.5, status, createdAt: new Date().toISOString(),
    client: { id: `client-${id}`, fullName: 'Test Client' },
    offer: { id: item.id, title: item.title, pickupStart: item.pickupStart, pickupEnd: item.pickupEnd, shop: { id: shop.id, name: shop.name } },
  };
}

describe('MerchantOffersComponent', () => {
  let fixture: ComponentFixture<MerchantOffersComponent>;
  let merchant: {
    getMyShops: ReturnType<typeof vi.fn>;
    getIncomingReservations: ReturnType<typeof vi.fn>;
    createOffer: ReturnType<typeof vi.fn>;
    updateOffer: ReturnType<typeof vi.fn>;
    cancelOffer: ReturnType<typeof vi.fn>;
  };

  function create(): void {
    TestBed.configureTestingModule({
      imports: [MerchantOffersComponent],
      providers: [provideRouter([]), { provide: MerchantService, useValue: merchant }],
    });
    fixture = TestBed.createComponent(MerchantOffersComponent);
    fixture.detectChanges();
  }

  it('shows loading and then the honest no-session-offers state', () => {
    const shops = new Subject<Shop[]>();
    merchant = { getMyShops: vi.fn(() => shops), getIncomingReservations: vi.fn(), createOffer: vi.fn(), updateOffer: vi.fn(), cancelOffer: vi.fn() };
    create();
    expect(fixture.nativeElement.textContent).toContain('Loading your shops');
    shops.next([shop]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No offers created during this visit');
    expect(fixture.nativeElement.textContent).toContain('does not currently provide a merchant-owned offer listing endpoint');
  });

  it('shows an error and retry action if shop loading fails', () => {
    merchant = { getMyShops: vi.fn(() => throwError(() => new Error('offline'))), getIncomingReservations: vi.fn(), createOffer: vi.fn(), updateOffer: vi.fn(), cancelOffer: vi.fn() };
    create();
    expect(fixture.nativeElement.textContent).toContain('We couldn’t load your shops');
  });

  it('creates an offer with the backend DTO fields and adds the returned offer', () => {
    const created = offer();
    merchant = { getMyShops: vi.fn(() => of([shop])), getIncomingReservations: vi.fn(), createOffer: vi.fn(() => of(created)), updateOffer: vi.fn(), cancelOffer: vi.fn() };
    create();
    fixture.componentInstance.startCreate();
    const start = new Date(Date.now() + 60 * 60_000);
    const end = new Date(Date.now() + 2 * 60 * 60_000);
    fixture.componentInstance.formValue = {
      shopId: shop.id, type: 'surprise_basket', title: 'Evening bread bag', description: 'Fresh baked goods',
      discountedPrice: '4.5', originalPrice: '10', quantityAvailable: '5',
      pickupStart: localDateTime(start), pickupEnd: localDateTime(end), diet: '', imageUrl: '',
    };
    fixture.componentInstance.save();
    expect(merchant.createOffer).toHaveBeenCalledWith(expect.objectContaining({ shopId: shop.id, type: 'surprise_basket', discountedPrice: 4.5, originalPrice: 10, quantityAvailable: 5 }));
    expect(fixture.componentInstance.sessionOffers()).toEqual([created]);
  });

  it('edits an offer using total capacity including non-cancelled reservations', () => {
    const item = offer();
    merchant = {
      getMyShops: vi.fn(() => of([shop])),
      getIncomingReservations: vi.fn(() => of([reservation('p', 'PENDING', 2), reservation('c', 'COMPLETED', 1), reservation('x', 'CANCELLED', 7)])),
      createOffer: vi.fn(), updateOffer: vi.fn(() => of({ ...item, title: 'Updated title' })), cancelOffer: vi.fn(),
    };
    create();
    fixture.componentInstance.sessionOffers.set([item]);
    fixture.componentInstance.startEdit(item);
    expect(fixture.componentInstance.formValue.quantityAvailable).toBe('8');
    fixture.componentInstance.formValue.title = 'Updated title';
    fixture.componentInstance.save();
    expect(merchant.updateOffer).toHaveBeenCalledWith(item.id, expect.objectContaining({ quantityAvailable: 8, title: 'Updated title' }));
    expect(fixture.componentInstance.sessionOffers()[0].title).toBe('Updated title');
  });

  it('only offers cancellation for active or sold-out statuses and confirms before calling the API', () => {
    const active = offer();
    const cancelled = offer({ status: 'cancelled', isAvailable: false });
    const updated = offer({ status: 'cancelled', isAvailable: false });
    merchant = { getMyShops: vi.fn(() => of([shop])), getIncomingReservations: vi.fn(), createOffer: vi.fn(), updateOffer: vi.fn(), cancelOffer: vi.fn(() => of(updated)) };
    create();
    fixture.componentInstance.sessionOffers.set([active, cancelled]);
    expect(fixture.componentInstance.canCancel(active)).toBe(true);
    expect(fixture.componentInstance.canCancel(offer({ status: 'expired' }))).toBe(false);
    expect(fixture.componentInstance.canCancel(cancelled)).toBe(false);
    fixture.componentInstance.requestCancel(active);
    expect(merchant.cancelOffer).not.toHaveBeenCalled();
    fixture.componentInstance.confirmCancel();
    expect(merchant.cancelOffer).toHaveBeenCalledWith(active.id);
    expect(fixture.componentInstance.sessionOffers()[0].status).toBe('cancelled');
  });

  it('surfaces stock conflicts and API errors', () => {
    const item = offer();
    merchant = {
      getMyShops: vi.fn(() => of([shop])), getIncomingReservations: vi.fn(() => of([])), createOffer: vi.fn(),
      updateOffer: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'capacity conflict' } }))), cancelOffer: vi.fn(),
    };
    create();
    fixture.componentInstance.sessionOffers.set([item]);
    fixture.componentInstance.startEdit(item);
    fixture.componentInstance.save();
    expect(fixture.componentInstance.formError()).toContain('capacity conflict');
    expect(fixture.componentInstance.saving()).toBe(false);
  });
});
