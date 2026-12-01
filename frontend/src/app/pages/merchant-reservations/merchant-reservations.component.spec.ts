import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { MerchantService } from '../../core/services/merchant.service';
import { Reservation } from '../../models/reservation.model';
import { MerchantReservationsComponent } from './merchant-reservations.component';
import { routes } from '../../app.routes';

const reservations: Reservation[] = [
  { id: 'pending-12345678', quantity: 2, unitPrice: 4, totalPrice: 8, status: 'PENDING', fulfillmentType: 'pickup', createdAt: '2026-11-28T10:00:00Z', payment: { method: 'cash', status: 'pending', amount: 8, paidAt: null }, delivery: null, client: { id: 'client-1', fullName: 'Alex Client' }, offer: { id: 'offer-1', title: 'Bakery box', pickupStart: '2026-11-29T16:00:00Z', pickupEnd: '2026-11-29T18:00:00Z', shop: { id: 'shop-1', name: 'Green Bakery' } } },
  { id: 'confirmed-123456', quantity: 1, unitPrice: 6, totalPrice: 6, status: 'CONFIRMED', fulfillmentType: 'pickup', createdAt: '2026-11-28T09:00:00Z', payment: { method: 'cash', status: 'pending', amount: 6, paidAt: null }, delivery: null, client: { id: 'client-2', fullName: 'Sam Customer' }, offer: { id: 'offer-2', title: 'Soup bundle', pickupStart: '2026-11-29T16:00:00Z', pickupEnd: '2026-11-29T18:00:00Z', shop: { id: 'shop-1', name: 'Green Bakery' } } },
  { id: 'completed-12345', quantity: 1, unitPrice: 3, totalPrice: 3, status: 'COMPLETED', fulfillmentType: 'pickup', createdAt: '2026-11-27T09:00:00Z', payment: { method: 'cash', status: 'paid', amount: 3, paidAt: '2026-11-27T10:00:00Z' }, delivery: null, client: { id: 'client-3', fullName: 'Casey Client' }, offer: { id: 'offer-3', title: 'Fruit bag', pickupStart: '2026-11-28T16:00:00Z', pickupEnd: '2026-11-28T18:00:00Z', shop: { id: 'shop-1', name: 'Green Bakery' } } },
  { id: 'cancelled-1234', quantity: 1, unitPrice: 2, totalPrice: 2, status: 'CANCELLED', fulfillmentType: 'pickup', createdAt: '2026-11-26T09:00:00Z', payment: { method: 'cash', status: 'failed', amount: 2, paidAt: null }, delivery: null, client: { id: 'client-4', fullName: 'Taylor Client' }, offer: { id: 'offer-4', title: 'Bread loaf', pickupStart: '2026-11-27T16:00:00Z', pickupEnd: '2026-11-27T18:00:00Z', shop: { id: 'shop-1', name: 'Green Bakery' } } },
];

describe('MerchantReservationsComponent', () => {
  const setup = async (getReservations = vi.fn(() => of(reservations)), updateStatus = vi.fn(() => of(reservations[0]))) => {
    TestBed.configureTestingModule({ imports: [MerchantReservationsComponent], providers: [{ provide: MerchantService, useValue: { getIncomingReservations: getReservations, updateReservationStatus: updateStatus } }] });
    const fixture = TestBed.createComponent(MerchantReservationsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, getReservations, updateStatus };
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
    expect([...fixture.nativeElement.querySelectorAll('button')].some((button: Element) => button.textContent?.includes('Try again'))).toBe(true);
  });

  it('posts each allowed merchant status action and refreshes after success', async () => {
    const { component, getReservations, updateStatus } = await setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    component.requestStatusChange(reservations[0], 'CONFIRMED');
    component.requestStatusChange(reservations[0], 'CANCELLED');
    component.requestStatusChange(reservations[1], 'COMPLETED');
    component.requestStatusChange(reservations[1], 'CANCELLED');
    expect(updateStatus).toHaveBeenNthCalledWith(1, reservations[0].id, 'CONFIRMED');
    expect(updateStatus).toHaveBeenNthCalledWith(2, reservations[0].id, 'CANCELLED');
    expect(updateStatus).toHaveBeenNthCalledWith(3, reservations[1].id, 'COMPLETED');
    expect(updateStatus).toHaveBeenNthCalledWith(4, reservations[1].id, 'CANCELLED');
    expect(getReservations).toHaveBeenCalledTimes(5);
    vi.restoreAllMocks();
  });

  it('does not offer completion for delivery reservations but preserves pickup completion', async () => {
    const { component } = await setup();
    const delivery = { ...reservations[1], id: 'delivery-reservation', fulfillmentType: 'delivery' as const };
    expect(component.availableActions(delivery).map((action) => action.status)).not.toContain('COMPLETED');
    expect(component.availableActions(reservations[1]).map((action) => action.status)).toContain('COMPLETED');
    // The API contract defaults fulfillmentType to pickup; tolerate legacy/malformed absent values as pickup.
    const legacy = { ...reservations[1], fulfillmentType: undefined } as unknown as Reservation;
    expect(component.availableActions(legacy).map((action) => action.status)).toContain('COMPLETED');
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
    const { component } = await setup(vi.fn(() => of(reservations)), vi.fn(() => throwError(() => conflict)));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    component.requestStatusChange(reservations[0], 'CONFIRMED');
    expect(component.reservations()[0].status).toBe('PENDING');
    expect(component.actionError()).toBe('Transition de statut non autorisée');
    vi.restoreAllMocks();
  });

  it('keeps the incoming reservations route under the merchant role guard', () => {
    const merchantRoute = routes.find((route) => route.path === 'merchant');
    expect(merchantRoute?.canActivate).toHaveLength(1);
    expect(merchantRoute?.children?.find((route) => route.path === 'reservations')?.component).toBe(MerchantReservationsComponent);
  });
});
