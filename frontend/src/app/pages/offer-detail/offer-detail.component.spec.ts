import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WritableSignal, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { ListingService } from '../../core/services/listing.service';
import { ReservationsService } from '../../core/services/reservations.service';
import { OfferDetail } from '../../models/offer-detail.model';
import { CreateReservationResponse } from '../../core/services/reservations.service';
import { OfferDetailComponent } from './offer-detail.component';

describe('OfferDetailComponent reservation flow', () => {
  const offer: OfferDetail = {
    id: 'offer-1', type: 'box', title: 'Rescue bag', description: 'Food for pickup',
    price: 5, originalPrice: 10, quantityAvailable: 3, pickupTime: '17:00 - 19:00',
    pickupStart: '2026-01-01T17:00:00.000Z', pickupEnd: '2026-01-01T19:00:00.000Z',
    diet: null, imageUrl: null, status: 'active', isAvailable: true,
    createdAt: '2026-01-01T10:00:00.000Z',
    shop: { id: 'shop-1', name: 'Local Shop', description: null, category: null, address: 'Main St', imageUrl: null, latitude: null, longitude: null },
  };
  const createdReservation: CreateReservationResponse = {
    id: 'reservation-12345678', quantity: 2, unitPrice: 5, totalPrice: 10,
    paymentMethod: 'cash', deliveryFee: 0, amountToPay: 10,
    status: 'PENDING', fulfillmentType: 'pickup', createdAt: '2026-01-01T10:00:00.000Z',
    payment: { method: 'cash', status: 'pending', amount: 10, paidAt: null }, delivery: null,
    client: { id: 'client-1', fullName: 'A Client' },
    offer: {
      id: 'offer-1', title: 'Rescue bag', pickupStart: offer.pickupStart,
      pickupEnd: offer.pickupEnd, shop: { id: 'shop-1', name: 'Local Shop' },
    },
  };
  const getOffer = vi.fn(() => of(offer));
  const createReservation = vi.fn(() => of(createdReservation));
  const presentAlert = vi.fn(async () => undefined);
  const dismissAlert = vi.fn(async () => ({ role: 'confirm' }));
  const createAlert = vi.fn(async () => ({ present: presentAlert, onDidDismiss: dismissAlert }));
  const createToast = vi.fn(async () => ({ present: vi.fn(async () => undefined) }));
  let component: OfferDetailComponent;
  let fixture: ComponentFixture<OfferDetailComponent>;
  let currentUser: WritableSignal<{ id: string; role: string } | null>;

  beforeEach(() => {
    currentUser = signal({ id: 'client-1', role: 'client' });
    getOffer.mockClear();
    createReservation.mockClear();
    presentAlert.mockClear();
    dismissAlert.mockClear();
    createAlert.mockClear();
    createToast.mockClear();
    TestBed.configureTestingModule({
      imports: [OfferDetailComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'offer-1' } } } },
        { provide: ListingService, useValue: { getOffer } },
        { provide: ReservationsService, useValue: { create: createReservation } },
        { provide: AuthService, useValue: { user: currentUser.asReadonly() } },
        { provide: AlertController, useValue: { create: createAlert } },
        { provide: ToastController, useValue: { create: createToast } },
      ],
    });
    fixture = TestBed.createComponent(OfferDetailComponent);
    component = fixture.componentInstance;
    component.offer.set(offer);
  });

  it('allows a client to reserve an available in-stock offer', () => {
    expect(component.canReserve()).toBe(true);
  });

  it.each(['merchant', 'admin'])('blocks the %s role from creating reservations', async (role) => {
    currentUser.set({ id: 'other-user', role });
    expect(component.canReserve()).toBe(false);
    await component.reserve();
    expect(createAlert).not.toHaveBeenCalled();
    expect(createReservation).not.toHaveBeenCalled();
  });

  it('blocks unauthenticated users from creating reservations', async () => {
    currentUser.set(null);
    expect(component.canReserve()).toBe(false);
    await component.reserve();
    expect(createAlert).not.toHaveBeenCalled();
    expect(createReservation).not.toHaveBeenCalled();
  });

  it('blocks unavailable offers even for an authenticated client', async () => {
    component.offer.set({ ...offer, quantityAvailable: 0, isAvailable: false, status: 'sold_out' });
    expect(component.canReserve()).toBe(false);
    await component.reserve();
    expect(createAlert).not.toHaveBeenCalled();
    expect(createReservation).not.toHaveBeenCalled();
  });

  it('shows the designed fallback when the offer image fails to load', () => {
    const offerWithImage = { ...offer, imageUrl: 'https://example.invalid/offer.jpg' };
    getOffer.mockReturnValueOnce(of(offerWithImage));
    fixture.detectChanges();

    const image = fixture.nativeElement.querySelector('.offer-photo-image') as HTMLImageElement;
    expect(image).not.toBeNull();
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.offer-photo-image')).toBeNull();
    expect(fixture.nativeElement.querySelector('.photo-fallback')).not.toBeNull();
  });

  it('confirms and sends the selected quantity, then refreshes offer availability', async () => {
    component.quantity.set(2);
    await Promise.all([component.reserve(), component.reserve()]);

    expect(createAlert).toHaveBeenCalledOnce();
    expect(presentAlert).toHaveBeenCalledOnce();
    expect(createReservation).toHaveBeenCalledWith({ offerId: 'offer-1', quantity: 2, fulfillmentType: 'pickup', paymentMethod: 'cash' });
    expect(component.reservationSuccess()).toEqual(createdReservation);
    expect(getOffer).toHaveBeenCalledOnce();
    expect(component.loading()).toBe(false);
    expect(createToast).toHaveBeenCalledOnce();
  });

  it('rejects quantities outside the available stock', () => {
    component.quantity.set(4);
    expect(component.canReserve()).toBe(false);
  });

  it.each([
    ['pickup', 'cash'], ['delivery', 'cash'],
  ] as const)('submits %s with %s using the exact backend payload', async (fulfillment, payment) => {
    component.setFulfillmentType(fulfillment);
    component.setPaymentMethod(payment);
    if (fulfillment === 'delivery') component.setDeliveryAddress('  12 Main Street  ');
    await component.reserve();
    expect(createReservation).toHaveBeenCalledWith({
      offerId: 'offer-1', quantity: 1, fulfillmentType: fulfillment, paymentMethod: payment,
      ...(fulfillment === 'delivery' ? { deliveryAddress: '12 Main Street' } : {}),
    });
  });

  it('offers cash only as the available payment method', () => {
    fixture.detectChanges();
    component.setPaymentMethod('card');
    fixture.detectChanges();
    expect(component.paymentMethod()).toBe('cash');
    expect(fixture.nativeElement.querySelector('input[name="payment"][value="card"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Payment: cash when you collect your basket');
  });

  it('requires a delivery address and rejects addresses longer than 255 characters', () => {
    component.setFulfillmentType('delivery');
    expect(component.canReserve()).toBe(false);
    expect(component.deliveryAddressError()).toContain('Enter a delivery address');
    component.setDeliveryAddress('x'.repeat(256));
    expect(component.canReserve()).toBe(false);
    expect(component.deliveryAddressError()).toContain('255');
  });

  it('uses the server amountToPay and shows basket total separately', () => {
    fixture.detectChanges();
    component.setFulfillmentType('delivery');
    component.setDeliveryAddress('12 Main Street');
    component.quantity.set(2);
    component.reservationSuccess.set({ ...createdReservation, payment: { ...createdReservation.payment!, amount: 11.25 }, deliveryFee: 1.25, amountToPay: 11.25 });
    expect(component.basketTotal()).toBe(10);
    expect(component.reservationSuccess()?.amountToPay).toBe(11.25);
    expect(component.reservationSuccess()?.deliveryFee).toBe(1.25);
    fixture.detectChanges();
    const summary = fixture.nativeElement.textContent.replace(/\s+/g, ' ');
    expect(summary).toMatch(/Basket total\s*TND10/);
    expect(summary).toMatch(/Total amount to pay\s*TND11\.25/);
  });

  it('keeps the successful multiple-item delivery summary from the server after offer refresh resets the form', async () => {
    const deliveredBooking: CreateReservationResponse = {
      ...createdReservation,
      quantity: 2,
      unitPrice: 5,
      totalPrice: 10,
      fulfillmentType: 'delivery',
      deliveryFee: 1.25,
      amountToPay: 11.25,
      payment: { method: 'cash', status: 'pending', amount: 11.25, paidAt: null },
      delivery: { status: 'requested', address: '12 Main Street', fee: 1.25 },
    };
    createReservation.mockReturnValueOnce(of(deliveredBooking));
    fixture.detectChanges();
    component.setFulfillmentType('delivery');
    component.setDeliveryAddress('12 Main Street');
    component.quantity.set(2);
    await component.reserve();
    fixture.detectChanges();
    expect(component.quantity()).toBe(1);
    const summary = (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
    expect(summary).toContain('TND5 × 2');
    expect(summary).toMatch(/Basket total\s*TND10/);
    expect(summary).toMatch(/Delivery fee\s*TND1\.25/);
    expect(summary).toMatch(/Total amount to pay\s*TND11\.25/);
  });

  it('surfaces unavailable offer and insufficient stock API messages', async () => {
    createReservation.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Insufficient stock' } })));
    await component.reserve();
    expect(component.bookingError()).toBe('Insufficient stock');
    createReservation.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'This offer was cancelled' } })));
    await component.reserve();
    expect(component.bookingError()).toBe('This offer was cancelled');
  });
});
