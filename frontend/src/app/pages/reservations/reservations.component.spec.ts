import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReservationsService } from '../../core/services/reservations.service';
import { AuthService } from '../../core/services/auth.service';
import { DeliveryStatus, PaymentStatus, Reservation } from '../../models/reservation.model';
import { ReservationsComponent } from './reservations.component';

const makeReservation = (id: string, overrides: Partial<Reservation> = {}): Reservation => ({
  id,
  quantity: 2,
  unitPrice: 5,
  totalPrice: 10,
  status: 'PENDING',
  fulfillmentType: 'pickup',
  createdAt: '2026-01-01T10:00:00Z',
  payment: { method: 'cash', status: 'pending', amount: 10, paidAt: null },
  delivery: null,
  client: { id: 'client-1', fullName: 'Client' },
  offer: {
    id: `offer-${id}`,
    title: 'Food box',
    pickupStart: '2026-01-01T17:00:00Z',
    pickupEnd: '2026-01-01T19:00:00Z',
    shop: { id: 'shop-1', name: 'Shop' },
  },
  ...overrides,
});

describe('ReservationsComponent', () => {
  const pickupCash = makeReservation('pickup-cash', { status: 'CONFIRMED' });
  const pickupCard = makeReservation('pickup-card', {
    status: 'CONFIRMED',
    payment: { method: 'card', status: 'paid', amount: 10, paidAt: '2026-01-01T12:00:00Z' },
  });
  const deliveryCash = makeReservation('delivery-cash', {
    fulfillmentType: 'delivery',
    payment: { method: 'cash', status: 'pending', amount: 11.25, paidAt: null },
    delivery: { status: 'requested', address: '12 Main Street', fee: 1.25 },
  });
  const deliveryCard = makeReservation('delivery-card', {
    fulfillmentType: 'delivery',
    payment: { method: 'card', status: 'paid', amount: 11.25, paidAt: '2026-01-01T12:00:00Z' },
    delivery: { status: 'picked_up', address: '24 Market Road', fee: 1.25 },
  });
  const initialItems = [pickupCash, pickupCard, deliveryCash, deliveryCard];
  let fixture: ComponentFixture<ReservationsComponent>;
  let component: ReservationsComponent;
  let loadedItems: Reservation[];
  let loadReservations: ReturnType<typeof vi.fn>;
  let cancel: ReturnType<typeof vi.fn>;
  let getPickupQrCode: ReturnType<typeof vi.fn>;
  let dismissRole: string;
  const toastPresent = vi.fn(async () => undefined);
  const toastCreate = vi.fn(async () => ({ present: toastPresent }));

  beforeEach(() => {
    loadedItems = initialItems;
    dismissRole = 'cancel';
    loadReservations = vi.fn(() => of(loadedItems));
    cancel = vi.fn(() => of(undefined));
    getPickupQrCode = vi.fn(() =>
      of({
        reservationId: pickupCash.id,
        qrCodeDataUrl: 'data:image/png;base64,qr-image',
        format: 'image/png' as const,
      }),
    );
    const alertCreate = vi.fn(async () => ({
      present: vi.fn(async () => undefined),
      onDidDismiss: async () => ({ role: dismissRole }),
    }));
    TestBed.configureTestingModule({
      imports: [ReservationsComponent],
      providers: [
        { provide: ReservationsService, useValue: { loadReservations, cancel, getPickupQrCode } },
        { provide: AuthService, useValue: { user: () => ({ role: 'client' }) } },
        provideRouter([]),
        { provide: AlertController, useValue: { create: alertCreate } },
        { provide: ToastController, useValue: { create: toastCreate } },
      ],
    });
    fixture = TestBed.createComponent(ReservationsComponent);
    component = fixture.componentInstance;
    toastPresent.mockClear();
    toastCreate.mockClear();
  });

  it('renders pickup cash/card and delivery cash/card with distinct basket and payment amounts', () => {
    fixture.detectChanges();
    const content = fixture.nativeElement.textContent as string;
    expect(content).toContain('No delivery is required for this pickup reservation.');
    expect(content).toContain('12 Main Street');
    expect(content).toContain('Cash');
    expect(content).toContain('Card');
    expect(content).toContain('TND10');
    expect(content).toContain('TND11.25');
  });

  it.each(['pending', 'paid', 'failed', 'refunded'] as PaymentStatus[])('labels payment status %s', (status) => {
    expect(component.paymentStatusLabel(status)).toBe(status[0].toUpperCase() + status.slice(1));
  });

  it.each(['requested', 'assigned', 'picked_up', 'delivered', 'cancelled'] as DeliveryStatus[])(
    'labels delivery status %s',
    (status) => {
      expect(component.deliveryStatusLabel(status)).toBe(
        status.replace('_', ' ').replace(/^./, (letter) => letter.toUpperCase()),
      );
    },
  );

  it('supports null delivery and filters active, completed and cancelled reservations', () => {
    expect(pickupCash.delivery).toBeNull();
    component.reservations.set([
      makeReservation('pending-pickup', { status: 'PENDING' }),
      makeReservation('confirmed', { status: 'CONFIRMED' }),
      makeReservation('complete', { status: 'COMPLETED' }),
      makeReservation('cancelled', { status: 'CANCELLED' }),
    ]);
    component.filter.set('active');
    expect(component.filteredReservations().map((item) => item.status)).toEqual(['PENDING', 'CONFIRMED']);
    component.filter.set('completed');
    expect(component.filteredReservations().map((item) => item.id)).toEqual(['complete']);
    component.filter.set('cancelled');
    expect(component.filteredReservations().map((item) => item.id)).toEqual(['cancelled']);
  });

  it('keeps cancellation available for delivery and displays the backend 400 message', async () => {
    dismissRole = 'destructive';
    cancel.mockImplementationOnce(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'Delivery is already in progress and cannot be cancelled' },
          }),
      ),
    );
    fixture.detectChanges();
    expect(component.isCancelable(deliveryCard.status)).toBe(true);
    await component.confirmCancellation(deliveryCard);
    expect(cancel).toHaveBeenCalledWith(deliveryCard.id);
    expect(component.cancellationErrors()[deliveryCard.id]).toBe(
      'Delivery is already in progress and cannot be cancelled',
    );
    expect(toastCreate).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Delivery is already in progress and cannot be cancelled', color: 'danger' }),
    );
  });

  it('refreshes the reservation list after successful cancellation', async () => {
    dismissRole = 'destructive';
    fixture.detectChanges();
    await component.confirmCancellation(pickupCash);
    expect(cancel).toHaveBeenCalledWith(pickupCash.id);
    expect(loadReservations).toHaveBeenCalledTimes(2);
  });

  it('renders loading, empty and error states', async () => {
    fixture.detectChanges();
    const pending = new Subject<Reservation[]>();
    loadReservations.mockReturnValueOnce(pending);
    component.loadReservations();
    fixture.detectChanges();
    expect(component.isLoading()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Loading your reservations');
    pending.next([]);
    pending.complete();
    await fixture.whenStable();
    fixture.detectChanges();
    loadedItems = [];
    expect(fixture.nativeElement.textContent).toContain('Your saved pickups will appear here.');
    loadReservations.mockImplementationOnce(() => throwError(() => new Error('offline')));
    component.loadReservations();
    fixture.detectChanges();
    expect(component.loadError()).toBe('We could not load your reservations. Please try again.');
    expect(fixture.nativeElement.textContent).toContain('Your reservations could not load.');
  });

  it('only enables cancellation for client/admin reservations not already terminal', () => {
    expect(component.isCancelable('PENDING')).toBe(true);
    expect(component.isCancelable('CONFIRMED')).toBe(true);
    expect(component.isCancelable('COMPLETED')).toBe(false);
    expect(component.isCancelable('CANCELLED')).toBe(false);
  });

  it('shows the reveal action only for confirmed pickup reservations', () => {
    loadedItems = [
      makeReservation('pending-pickup', { status: 'PENDING' }),
      makeReservation('confirmed-pickup', { status: 'CONFIRMED' }),
      deliveryCash,
      makeReservation('cancelled-pickup', { status: 'CANCELLED' }),
      makeReservation('completed-pickup', { status: 'COMPLETED' }),
    ];
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.pickup-qr-toggle').length).toBe(1);
  });

  it('allows a confirmed pickup QR and denies pending or delivery reservations', () => {
    expect(component.canRevealPickupQr(pickupCash)).toBe(true);
    expect(component.canRevealPickupQr(makeReservation('pending-pickup', { status: 'PENDING' }))).toBe(false);
    expect(component.canRevealPickupQr(deliveryCash)).toBe(false);
  });

  it('shows loading and the returned image, then reuses the retrieved QR after hiding it', () => {
    const request = new Subject<{ reservationId: string; qrCodeDataUrl: string; format: 'image/png' }>();
    getPickupQrCode.mockReturnValueOnce(request);
    fixture.detectChanges();

    component.togglePickupQr(pickupCash);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Loading your pickup QR code');
    expect(getPickupQrCode).toHaveBeenCalledTimes(1);

    request.next({
      reservationId: pickupCash.id,
      qrCodeDataUrl: 'data:image/png;base64,qr-image',
      format: 'image/png',
    });
    request.complete();
    fixture.detectChanges();
    const image = fixture.nativeElement.querySelector('.pickup-qr-image') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('data:image/png;base64,qr-image');
    expect(image.alt).toContain(pickupCash.offer.title);

    component.togglePickupQr(pickupCash);
    component.togglePickupQr(pickupCash);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pickup-qr-image')).not.toBeNull();
    expect(getPickupQrCode).toHaveBeenCalledTimes(1);
  });

  it('does not issue duplicate requests while a QR request is in progress', () => {
    const request = new Subject<{ reservationId: string; qrCodeDataUrl: string; format: 'image/png' }>();
    getPickupQrCode.mockReturnValueOnce(request);
    fixture.detectChanges();

    component.togglePickupQr(pickupCash);
    component.togglePickupQr(pickupCash);
    component.togglePickupQr(pickupCash);
    expect(getPickupQrCode).toHaveBeenCalledTimes(1);
    expect(component.pickupQrStates()[pickupCash.id].loading).toBe(true);
  });

  it('shows a readable failure and retries the QR request', () => {
    getPickupQrCode.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409 }))).mockReturnValueOnce(
      of({
        reservationId: pickupCash.id,
        qrCodeDataUrl: 'data:image/png;base64,retried',
        format: 'image/png' as const,
      }),
    );
    fixture.detectChanges();
    component.togglePickupQr(pickupCash);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('not currently eligible for QR pickup');
    expect(fixture.nativeElement.querySelector('.pickup-qr-error').getAttribute('role')).toBe('alert');

    component.retryPickupQr(pickupCash);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pickup-qr-image').getAttribute('src')).toBe(
      'data:image/png;base64,retried',
    );
    expect(getPickupQrCode).toHaveBeenCalledTimes(2);
  });

  it('keeps QR loading and image state independent between reservations', () => {
    const second = makeReservation('second-pickup', { status: 'CONFIRMED' });
    const firstRequest = new Subject<{ reservationId: string; qrCodeDataUrl: string; format: 'image/png' }>();
    const secondRequest = new Subject<{ reservationId: string; qrCodeDataUrl: string; format: 'image/png' }>();
    getPickupQrCode.mockImplementation((id: string) => (id === pickupCash.id ? firstRequest : secondRequest));
    fixture.detectChanges();

    component.togglePickupQr(pickupCash);
    component.togglePickupQr(second);
    expect(component.pickupQrStates()[pickupCash.id].loading).toBe(true);
    expect(component.pickupQrStates()[second.id].loading).toBe(true);
    firstRequest.next({
      reservationId: pickupCash.id,
      qrCodeDataUrl: 'data:image/png;base64,first',
      format: 'image/png',
    });
    firstRequest.complete();
    expect(component.pickupQrStates()[pickupCash.id].qrCodeDataUrl).toBe('data:image/png;base64,first');
    expect(component.pickupQrStates()[second.id].loading).toBe(true);
    secondRequest.next({
      reservationId: second.id,
      qrCodeDataUrl: 'data:image/png;base64,second',
      format: 'image/png',
    });
    secondRequest.complete();
    expect(component.pickupQrStates()[second.id].qrCodeDataUrl).toBe('data:image/png;base64,second');
  });

  it.each([
    [400, 'invalid or unavailable'],
    [403, 'not authorized'],
    [404, 'could not find this reservation'],
    [409, 'not currently eligible'],
    [429, 'Too many QR requests'],
    [500, 'could not load the pickup QR code'],
  ])('maps QR error status %s to an understandable message', (status, message) => {
    getPickupQrCode.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status })));
    fixture.detectChanges();
    component.togglePickupQr(pickupCash);
    expect(component.pickupQrStates()[pickupCash.id].error).toContain(message as string);
  });
});
