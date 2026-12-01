import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MerchantService } from '../../core/services/merchant.service';
import { MerchantOffer, MerchantOfferStatus } from '../../models/merchant-offer.model';
import { OfferDetail } from '../../models/offer-detail.model';
import { Reservation } from '../../models/reservation.model';
import { Shop } from '../../models/shop.model';
import { MerchantOffersComponent } from './merchant-offers.component';

function localDateTime(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const shop: Shop = { id: 'shop-1', name: 'Green Bakery', description: null, category: 'Bakery', address: '1 Market Street', imageUrl: null, latitude: 36.8, longitude: 10.18, ownerId: 'merchant-1', createdAt: '2026-01-01T00:00:00Z' };
const secondShop: Shop = { ...shop, id: 'shop-2', name: 'Evening Kitchen' };

function offer(overrides: Partial<MerchantOffer> = {}): MerchantOffer {
  const start = new Date(Date.now() + 60 * 60_000);
  const end = new Date(Date.now() + 2 * 60 * 60_000);
  return {
    id: 'offer-1', type: 'surprise_basket', title: 'Evening bread bag', description: 'Fresh baked goods',
    price: 4.5, originalPrice: 10, quantityAvailable: 5, pickupTime: 'Today',
    pickupStart: start.toISOString(), pickupEnd: end.toISOString(), diet: null, imageUrl: null,
    status: 'active', isAvailable: true, createdAt: new Date().toISOString(), shopId: shop.id, shopName: shop.name,
    ...overrides,
  };
}

function offerDetail(overrides: Partial<OfferDetail> = {}): OfferDetail {
  const current = offer();
  return {
    id: current.id, type: current.type, title: current.title, description: current.description,
    price: current.price, originalPrice: current.originalPrice, quantityAvailable: current.quantityAvailable,
    pickupTime: current.pickupTime, pickupStart: current.pickupStart, pickupEnd: current.pickupEnd,
    diet: current.diet, imageUrl: current.imageUrl, status: current.status, isAvailable: current.isAvailable,
    createdAt: current.createdAt,
    shop: { id: current.shopId, name: current.shopName, description: null, category: 'bakery', address: 'Market', imageUrl: null, latitude: null, longitude: null },
    ...overrides,
  };
}

function reservation(id: string, status: Reservation['status'], quantity: number): Reservation {
  const item = offer();
  return {
    id, quantity, unitPrice: 4.5, totalPrice: quantity * 4.5, status, fulfillmentType: 'pickup', createdAt: new Date().toISOString(),
    payment: { method: 'cash', status: 'pending', amount: quantity * 4.5, paidAt: null }, delivery: null,
    client: { id: `client-${id}`, fullName: 'Test Client' },
    offer: { id: item.id, title: item.title, pickupStart: item.pickupStart, pickupEnd: item.pickupEnd, shop: { id: shop.id, name: shop.name } },
  };
}

describe('MerchantOffersComponent', () => {
  let fixture: ComponentFixture<MerchantOffersComponent>;
  let merchant: {
    getMyOffers: ReturnType<typeof vi.fn>;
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

  function merchantDefaults(offers: MerchantOffer[] = [offer()]): typeof merchant {
    return {
      getMyOffers: vi.fn(() => of(offers)), getMyShops: vi.fn(() => of([shop])),
      getIncomingReservations: vi.fn(() => of([])), createOffer: vi.fn(() => of(offerDetail())),
      updateOffer: vi.fn(() => of(offerDetail())), cancelOffer: vi.fn(() => of(offerDetail({ status: 'cancelled' }))),
    };
  }

  it('loads persistent merchant offers on page entry and refresh', () => {
    const offers = [offer()];
    merchant = merchantDefaults(offers);
    create();
    expect(merchant.getMyOffers).toHaveBeenCalledWith(undefined);
    expect(fixture.componentInstance.offers()).toEqual(offers);
    expect(fixture.nativeElement.textContent).toContain('Evening bread bag');
    fixture.componentInstance.loadOffers();
    expect(merchant.getMyOffers).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.offers()).toEqual(offers);
  });

  it('fetches offers again when the page is recreated after a reload', () => {
    const persistentOffers = [offer()];
    merchant = merchantDefaults(persistentOffers);
    create();
    fixture.destroy();
    TestBed.resetTestingModule();
    create();

    expect(merchant.getMyOffers).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.offers()).toEqual(persistentOffers);
  });

  it('displays offers belonging to multiple merchant shops using the API shop fields', () => {
    const offers = [offer({ description: 'Fresh baked goods', diet: 'vegetarian' }), offer({ id: 'offer-2', shopId: secondShop.id, shopName: secondShop.name, title: 'Soup box' })];
    merchant = merchantDefaults(offers);
    create();
    expect(fixture.componentInstance.offers().map((item) => item.shopName)).toEqual(['Green Bakery', 'Evening Kitchen']);
    expect(fixture.nativeElement.textContent).toContain('Evening Kitchen');
    expect(fixture.nativeElement.textContent).toContain('Fresh baked goods');
    expect(fixture.nativeElement.textContent).toContain('vegetarian');
    expect(fixture.nativeElement.textContent).toContain('Pickup time');
    expect(fixture.nativeElement.textContent).toContain('Availability');
    expect(fixture.nativeElement.textContent).toContain('Created');
  });

  it('renders distinct badges for every backend status', () => {
    const statuses: MerchantOfferStatus[] = ['active', 'sold_out', 'expired', 'cancelled'];
    merchant = merchantDefaults(statuses.map((status) => offer({ id: status, status })));
    create();

    for (const status of statuses) {
      const badge = fixture.nativeElement.querySelector(`.status-badge.${status}`);
      expect(badge).not.toBeNull();
      expect(badge.textContent.trim()).toBe(fixture.componentInstance.statusLabel(status));
    }
  });

  it('uses the server status filter for all statuses', () => {
    merchant = merchantDefaults();
    create();
    const statuses: MerchantOfferStatus[] = ['active', 'sold_out', 'expired', 'cancelled'];
    for (const status of statuses) {
      fixture.componentInstance.setFilter(status);
      expect(merchant.getMyOffers).toHaveBeenLastCalledWith(status);
    }
    fixture.componentInstance.setFilter('all');
    expect(merchant.getMyOffers).toHaveBeenLastCalledWith(undefined);
  });

  it('ignores an older response after the selected status changes', () => {
    const allResponse = new Subject<MerchantOffer[]>();
    const soldOutResponse = new Subject<MerchantOffer[]>();
    merchant = merchantDefaults();
    merchant.getMyOffers = vi.fn().mockReturnValueOnce(allResponse).mockReturnValueOnce(soldOutResponse);
    create();
    fixture.componentInstance.setFilter('sold_out');
    soldOutResponse.next([offer({ id: 'sold', status: 'sold_out' })]);
    allResponse.next([offer({ id: 'active', status: 'active' })]);
    expect(fixture.componentInstance.offers().map((item) => item.id)).toEqual(['sold']);
  });

  it('shows loading, empty and offers-load error with retry', () => {
    const pending = new Subject<MerchantOffer[]>();
    merchant = merchantDefaults();
    merchant.getMyOffers = vi.fn(() => pending);
    create();
    expect(fixture.nativeElement.textContent).toContain('Loading your offers');
    pending.next([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No offers yet');
    merchant.getMyOffers.mockImplementationOnce(() => throwError(() => new Error('offline')));
    fixture.componentInstance.loadOffers(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('We couldn’t load your offers');
    fixture.componentInstance.loadOffers(); fixture.detectChanges();
    expect(fixture.componentInstance.loadError()).toBe(false);
  });

  it('creates an offer using the create DTO then reloads the persistent list', () => {
    merchant = merchantDefaults([]);
    const created = offer({ id: 'created-offer', title: 'Created through API' });
    merchant.getMyOffers = vi.fn().mockReturnValueOnce(of([])).mockReturnValueOnce(of([created]));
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
    expect(merchant.getMyOffers).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.offers()).toEqual([created]);
  });

  it('blocks a second create submission while the first request is pending', () => {
    const pendingCreate = new Subject<OfferDetail>();
    merchant = merchantDefaults([]);
    merchant.createOffer = vi.fn(() => pendingCreate);
    create();
    fixture.componentInstance.startCreate();
    const start = new Date(Date.now() + 60 * 60_000);
    const end = new Date(Date.now() + 2 * 60 * 60_000);
    fixture.componentInstance.formValue = {
      shopId: shop.id, type: 'product', title: 'Fresh bread', description: '',
      discountedPrice: '2', originalPrice: '4', quantityAvailable: '5',
      pickupStart: localDateTime(start), pickupEnd: localDateTime(end), diet: '', imageUrl: '',
    };

    fixture.componentInstance.save();
    fixture.componentInstance.save();

    expect(merchant.createOffer).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.saving()).toBe(true);
    pendingCreate.next(offerDetail());
    expect(fixture.componentInstance.saving()).toBe(false);
  });

  it('edits an existing offer with total capacity including completed reservations', () => {
    const item = offer();
    merchant = merchantDefaults([item]);
    merchant.getIncomingReservations = vi.fn(() => of([reservation('p', 'PENDING', 2), reservation('c', 'COMPLETED', 1), reservation('x', 'CANCELLED', 7)]));
    merchant.updateOffer = vi.fn(() => of(offerDetail({ title: 'Updated title' })));
    const updated = offer({ title: 'Updated title' });
    merchant.getMyOffers = vi.fn().mockReturnValueOnce(of([item])).mockReturnValueOnce(of([updated]));
    create();
    fixture.componentInstance.startEdit(item);
    expect(fixture.componentInstance.formValue.quantityAvailable).toBe('8');
    fixture.componentInstance.formValue.title = 'Updated title';
    fixture.componentInstance.save();
    expect(merchant.updateOffer).toHaveBeenCalledWith(item.id, expect.objectContaining({ quantityAvailable: 8, title: 'Updated title' }));
    expect(merchant.getMyOffers).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.offers()).toEqual([updated]);
  });

  it('omits stock updates if reservation totals fail to load and reports 409 conflicts', () => {
    const item = offer();
    merchant = merchantDefaults([item]);
    merchant.getIncomingReservations = vi.fn(() => throwError(() => new Error('offline')));
    merchant.updateOffer = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'capacity conflict' } })));
    create();
    fixture.componentInstance.startEdit(item);
    expect(fixture.componentInstance.formValue.quantityAvailable).toBe('');
    expect(fixture.componentInstance.stockEditingUnavailable()).toBe(true);
    fixture.componentInstance.formValue.title = 'Edited title';
    fixture.componentInstance.save();
    expect(merchant.updateOffer).toHaveBeenCalledWith(item.id, expect.not.objectContaining({ quantityAvailable: expect.anything() }));
    expect(fixture.componentInstance.formError()).toContain('capacity conflict');
    expect(fixture.componentInstance.saving()).toBe(false);
  });

  it('confirms cancellation for eligible statuses and refreshes the list', () => {
    const active = offer();
    merchant = merchantDefaults([active]);
    const cancelled = offer({ status: 'cancelled' });
    merchant.getMyOffers = vi.fn().mockReturnValueOnce(of([active])).mockReturnValueOnce(of([cancelled]));
    create();
    fixture.componentInstance.requestCancel(active);
    expect(merchant.cancelOffer).not.toHaveBeenCalled();
    fixture.componentInstance.confirmCancel();
    expect(merchant.cancelOffer).toHaveBeenCalledWith(active.id);
    expect(merchant.getMyOffers).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.offers()).toEqual([cancelled]);
    expect(fixture.componentInstance.canCancel(offer({ status: 'expired' }))).toBe(false);
    expect(fixture.componentInstance.canCancel(offer({ status: 'cancelled' }))).toBe(false);
  });

  it('surfaces cancellation conflicts without pretending the offer changed', () => {
    const active = offer();
    merchant = merchantDefaults([active]);
    merchant.cancelOffer = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'reservation conflict' } })));
    create();
    fixture.componentInstance.requestCancel(active);
    fixture.componentInstance.confirmCancel();
    expect(fixture.componentInstance.offers()[0].status).toBe('active');
    expect(fixture.componentInstance.formError()).toContain('reservation conflict');
    expect(fixture.componentInstance.canceling()).toBe(false);
  });
});
