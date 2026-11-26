import { TestBed } from '@angular/core/testing';
import { WritableSignal, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { ListingService } from '../../core/services/listing.service';
import { ReservationsService } from '../../core/services/reservations.service';
import { OfferDetail } from '../../models/offer-detail.model';
import { Reservation } from '../../models/reservation.model';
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
  const createdReservation: Reservation = {
    id: 'reservation-12345678', quantity: 2, unitPrice: 5, totalPrice: 10,
    status: 'PENDING', createdAt: '2026-01-01T10:00:00.000Z',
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
    component = TestBed.createComponent(OfferDetailComponent).componentInstance;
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

  it('confirms and sends the selected quantity, then refreshes offer availability', async () => {
    component.quantity.set(2);
    await Promise.all([component.reserve(), component.reserve()]);

    expect(createAlert).toHaveBeenCalledOnce();
    expect(presentAlert).toHaveBeenCalledOnce();
    expect(createReservation).toHaveBeenCalledWith({ offerId: 'offer-1', quantity: 2 });
    expect(component.reservationSuccess()).toEqual(createdReservation);
    expect(getOffer).toHaveBeenCalledOnce();
    expect(component.loading()).toBe(false);
    expect(createToast).toHaveBeenCalledOnce();
  });

  it('rejects quantities outside the available stock', () => {
    component.quantity.set(4);
    expect(component.canReserve()).toBe(false);
  });
});
