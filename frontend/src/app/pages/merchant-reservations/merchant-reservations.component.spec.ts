import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { describe, expect, it, vi } from 'vitest';
import { Observable, of, Subject, throwError } from 'rxjs';
import { MerchantService } from '../../core/services/merchant.service';
import { Reservation } from '../../models/reservation.model';
import { PickupQrScanStartResult, PickupQrScannerService } from '../../core/services/pickup-qr-scanner.service';
import { MerchantReservationsComponent } from './merchant-reservations.component';
import { routes } from '../../app.routes';

const reservations: Reservation[] = [
  {
    id: 'pending-12345678',
    quantity: 2,
    unitPrice: 4,
    totalPrice: 8,
    status: 'PENDING',
    fulfillmentType: 'pickup',
    createdAt: '2026-11-28T10:00:00Z',
    payment: { method: 'cash', status: 'pending', amount: 8, paidAt: null },
    delivery: null,
    client: { id: 'client-1', fullName: 'Alex Client' },
    offer: {
      id: 'offer-1',
      title: 'Bakery box',
      pickupStart: '2026-11-29T16:00:00Z',
      pickupEnd: '2026-11-29T18:00:00Z',
      shop: { id: 'shop-1', name: 'Green Bakery' },
    },
  },
  {
    id: 'confirmed-123456',
    quantity: 1,
    unitPrice: 6,
    totalPrice: 6,
    status: 'CONFIRMED',
    fulfillmentType: 'pickup',
    createdAt: '2026-11-28T09:00:00Z',
    payment: { method: 'cash', status: 'pending', amount: 6, paidAt: null },
    delivery: null,
    client: { id: 'client-2', fullName: 'Sam Customer' },
    offer: {
      id: 'offer-2',
      title: 'Soup bundle',
      pickupStart: '2026-11-29T16:00:00Z',
      pickupEnd: '2026-11-29T18:00:00Z',
      shop: { id: 'shop-1', name: 'Green Bakery' },
    },
  },
  {
    id: 'completed-12345',
    quantity: 1,
    unitPrice: 3,
    totalPrice: 3,
    status: 'COMPLETED',
    fulfillmentType: 'pickup',
    createdAt: '2026-11-27T09:00:00Z',
    payment: { method: 'cash', status: 'paid', amount: 3, paidAt: '2026-11-27T10:00:00Z' },
    delivery: null,
    client: { id: 'client-3', fullName: 'Casey Client' },
    offer: {
      id: 'offer-3',
      title: 'Fruit bag',
      pickupStart: '2026-11-28T16:00:00Z',
      pickupEnd: '2026-11-28T18:00:00Z',
      shop: { id: 'shop-1', name: 'Green Bakery' },
    },
  },
  {
    id: 'cancelled-1234',
    quantity: 1,
    unitPrice: 2,
    totalPrice: 2,
    status: 'CANCELLED',
    fulfillmentType: 'pickup',
    createdAt: '2026-11-26T09:00:00Z',
    payment: { method: 'cash', status: 'failed', amount: 2, paidAt: null },
    delivery: null,
    client: { id: 'client-4', fullName: 'Taylor Client' },
    offer: {
      id: 'offer-4',
      title: 'Bread loaf',
      pickupStart: '2026-11-27T16:00:00Z',
      pickupEnd: '2026-11-27T18:00:00Z',
      shop: { id: 'shop-1', name: 'Green Bakery' },
    },
  },
];

describe('MerchantReservationsComponent', () => {
  const setup = async (
    getReservations: () => Observable<Reservation[]> = vi.fn(() => of(reservations)),
    updateStatus: (id: string, status: Reservation['status']) => Observable<Reservation> = vi.fn(() =>
      of(reservations[0]),
    ),
    validateQr: (token: string) => Observable<Reservation> = vi.fn(() =>
      of<Reservation>({
        ...reservations[1],
        status: 'COMPLETED',
        payment: { ...reservations[1].payment!, status: 'paid', paidAt: '2026-11-29T18:00:00Z' },
      }),
    ),
    startScanner: (onToken: (token: string) => void, onError: () => void) => Promise<PickupQrScanStartResult> = vi.fn(
      async () => 'started' as const,
    ),
    fragment: string | null = null,
  ) => {
    const activatedRoute = { snapshot: { fragment } };
    const router = { navigate: vi.fn().mockResolvedValue(true), navigateByUrl: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      imports: [MerchantReservationsComponent],
      providers: [
        {
          provide: MerchantService,
          useValue: {
            getIncomingReservations: getReservations,
            updateReservationStatus: updateStatus,
            validatePickupQrCode: validateQr,
          },
        },
        {
          provide: PickupQrScannerService,
          useValue: {
            start: startScanner,
            stop: vi.fn().mockResolvedValue(undefined),
            openSettings: vi.fn().mockResolvedValue(undefined),
          },
        },
        { provide: ActivatedRoute, useValue: activatedRoute },
        { provide: Router, useValue: router },
      ],
    });
    const fixture = TestBed.createComponent(MerchantReservationsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, getReservations, updateStatus, validateQr, startScanner, router };
  };

  it('loads and displays the backend reservation fields', async () => {
    const { fixture, getReservations } = await setup();
    expect(getReservations).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('Alex Client');
    expect(fixture.nativeElement.textContent).toContain('Bakery box');
    expect(fixture.nativeElement.textContent).toContain('Green Bakery');
  });

  it('filters each supported status and shows a filter empty state', async () => {
    const { fixture, component } = await setup();
    for (const status of ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] as const) {
      component.filter.set(status);
      expect(component.visibleReservations().map((item) => item.status)).toEqual([status]);
    }
    component.filter.set('ALL');
    expect(component.visibleReservations()).toHaveLength(4);
    component.reservations.set([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No reservations yet');
  });

  it('shows the load error and retry affordance', async () => {
    const { fixture } = await setup(vi.fn(() => throwError(() => new Error('offline'))));
    expect(fixture.nativeElement.textContent).toContain('We couldn’t load reservations');
    expect(
      [...fixture.nativeElement.querySelectorAll('button')].some((button: Element) =>
        button.textContent?.includes('Try again'),
      ),
    ).toBe(true);
  });

  it('posts each allowed merchant status action and refreshes after success', async () => {
    const { component, getReservations, updateStatus } = await setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    component.requestStatusChange(reservations[0], 'CONFIRMED');
    component.requestStatusChange(reservations[0], 'CANCELLED');
    component.requestStatusChange(reservations[1], 'CANCELLED');
    expect(updateStatus).toHaveBeenNthCalledWith(1, reservations[0].id, 'CONFIRMED');
    expect(updateStatus).toHaveBeenNthCalledWith(2, reservations[0].id, 'CANCELLED');
    expect(updateStatus).toHaveBeenNthCalledWith(3, reservations[1].id, 'CANCELLED');
    expect(updateStatus).toHaveBeenCalledTimes(3);
    expect(getReservations).toHaveBeenCalledTimes(4);
    vi.restoreAllMocks();
  });

  it('does not offer generic completion for pickup or delivery reservations', async () => {
    const { component } = await setup();
    const delivery = { ...reservations[1], id: 'delivery-reservation', fulfillmentType: 'delivery' as const };
    expect(component.availableActions(delivery).map((action) => action.status)).not.toContain('COMPLETED');
    expect(component.availableActions(reservations[1]).map((action) => action.status)).not.toContain('COMPLETED');
    expect(component.availableActions(reservations[1]).map((action) => action.status)).toContain('CANCELLED');
  });

  it('handles camera permission denial and offers settings instead of starting validation', async () => {
    const platform = vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    const start = vi.fn(async () => 'permission-denied' as const);
    try {
      const { fixture, component, validateQr } = await setup(undefined, undefined, undefined, start);
      await component.startPickupQrScan();
      fixture.detectChanges();
      expect(component.scanError()).toContain('Camera access is off');
      expect(component.cameraPermissionDenied()).toBe(true);
      expect(fixture.nativeElement.textContent).toContain('Open camera settings');
      expect(validateQr).not.toHaveBeenCalled();
    } finally {
      platform.mockRestore();
    }
  });

  it('shows browser-specific guidance when camera permission is denied on the web', async () => {
    const platform = vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('web');
    const start = vi.fn(async () => 'permission-denied' as const);
    try {
      const { fixture, component } = await setup(undefined, undefined, undefined, start);
      await component.startPickupQrScan();
      fixture.detectChanges();
      expect(component.scanError()).toContain('Allow camera access in your browser settings');
      expect(component.cameraPermissionDenied()).toBe(false);
      expect(fixture.nativeElement.textContent).toContain('Scan another code');
    } finally {
      platform.mockRestore();
    }
  });

  it('extracts the scanned raw token and validates once, then refreshes reservation/payment state', async () => {
    let onToken: ((token: string) => void) | undefined;
    const start = vi.fn(async (callback: (token: string) => void) => {
      onToken = callback;
      return 'started' as const;
    });

    const updated = {
      ...reservations[1],
      status: 'COMPLETED' as const,
      payment: { ...reservations[1].payment!, status: 'paid' as const, paidAt: '2026-11-29T18:00:00Z' },
    };
    const getReservations = vi.fn(() => of([reservations[0], updated, ...reservations.slice(2)]));
    const response = new Subject<Reservation>();
    const validateQr = vi.fn(() => response);
    const {
      component,
      validateQr: validate,
      getReservations: getList,
    } = await setup(getReservations, undefined, validateQr, start);
    await component.startPickupQrScan();
    onToken?.('uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo');
    onToken?.('uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo');
    expect(validate).toHaveBeenCalledOnce();
    expect(validate).toHaveBeenCalledWith('uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo');
    response.next(updated);
    response.complete();
    expect(component.notice()).toContain('Cash payment is marked paid');
    expect(component.reservations().find((item) => item.id === updated.id)?.status).toBe('COMPLETED');
    expect(component.reservations().find((item) => item.id === updated.id)?.payment?.status).toBe('paid');
    expect(getList).toHaveBeenCalledTimes(2);
  });

  it('consumes and validates a pickup token opened from a QR deep link', async () => {
    const token = 'uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo';
    const validateQr = vi.fn(() => of(reservations[1]));
    const { component, router } = await setup(undefined, undefined, validateQr, undefined, token);
    await vi.waitFor(() => expect(validateQr).toHaveBeenCalledWith(token));
    expect(router.navigateByUrl).toHaveBeenCalledWith('/merchant/reservations', { replaceUrl: true });
    expect(component.scanState()).toBe('idle');
  });

  it('shows backend invalid, unknown-shop, used-code and delivery errors without retrying automatically', async () => {
    const cases = [
      [400, { message: 'Jeton QR invalide' }, 'QR code is invalid'],
      [400, { message: 'Ce QR code ne correspond pas à un retrait' }, 'for delivery'],
      [404, { message: 'QR code introuvable' }, 'not recognized for your shop'],
      [409, { message: 'La réservation doit être confirmée' }, 'not confirmed'],
    ] as const;
    for (const [status, error, expected] of cases) {
      const validateQr = vi.fn(() => throwError(() => new HttpErrorResponse({ status, error })));
      let onToken: ((token: string) => void) | undefined;
      const start = vi.fn(async (callback: (token: string) => void) => {
        onToken = callback;
        return 'started' as const;
      });
      const { component, validateQr: validate } = await setup(undefined, undefined, validateQr, start);
      await component.startPickupQrScan();
      onToken?.('uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo');
      expect(validate).toHaveBeenCalledOnce();
      expect(component.scanError()).toContain(expected);
      TestBed.resetTestingModule();
    }
  });

  it('shows a temporary failure for network errors', async () => {
    const validateQr = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 0 })));
    let onToken: ((token: string) => void) | undefined;
    const start = vi.fn(async (callback: (token: string) => void) => {
      onToken = callback;
      return 'started' as const;
    });
    const { component } = await setup(undefined, undefined, validateQr, start);
    await component.startPickupQrScan();
    onToken?.('uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo');
    expect(component.scanError()).toContain('temporarily unavailable');
  });

  it('asks for confirmation and does not submit when dismissed', async () => {
    const { component, updateStatus } = await setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    component.requestStatusChange(reservations[0], 'CONFIRMED');
    expect(updateStatus).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('handles backend transition conflicts without changing local status', async () => {
    const conflict = new HttpErrorResponse({ status: 400, error: { message: 'Transition de statut non autorisée' } });
    const { component } = await setup(
      vi.fn(() => of(reservations)),
      vi.fn(() => throwError(() => conflict)),
    );
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    component.requestStatusChange(reservations[0], 'CONFIRMED');
    expect(component.reservations()[0].status).toBe('PENDING');
    expect(component.actionError()).toBe('Transition de statut non autorisée');
    vi.restoreAllMocks();
  });

  it('keeps the incoming reservations route under the merchant role guard', () => {
    const merchantRoute = routes.find((route) => route.path === 'merchant');
    expect(merchantRoute?.canActivate).toHaveLength(1);
    expect(merchantRoute?.children?.find((route) => route.path === 'reservations')?.component).toBe(
      MerchantReservationsComponent,
    );
  });
});
