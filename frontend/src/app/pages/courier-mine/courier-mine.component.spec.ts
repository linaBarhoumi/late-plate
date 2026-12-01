import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeliveriesService } from '../../core/services/deliveries.service';
import { Delivery } from '../../models/delivery.model';
import { CourierMineComponent } from './courier-mine.component';

const assigned: Delivery = {
  id: 'delivery-mine', status: 'assigned', deliveryAddress: '12 Market Street', deliveryFee: 1.25,
  reservationId: 'reservation-2', quantity: 1, offerTitle: 'Soup bundle', pickupStart: '2026-12-01T16:00:00Z', pickupEnd: '2026-12-01T18:00:00Z',
  shopId: 'shop-2', shopName: 'Green Kitchen', shopAddress: '2 Market Street', paymentMethod: 'cash', amountToCollect: 11.25,
  clientName: 'Alex Customer', clientPhone: '555-0133', createdAt: '2026-12-01T12:00:00Z', pickedUpAt: null, deliveredAt: null,
};

describe('CourierMineComponent', () => {
  let fixture: ComponentFixture<CourierMineComponent>;
  let component: CourierMineComponent;
  let getMine: ReturnType<typeof vi.fn>;
  let pickup: ReturnType<typeof vi.fn>;
  let deliver: ReturnType<typeof vi.fn>;
  let rows: Delivery[];
  let confirmationRole: string;
  const alertPresent = vi.fn(async () => undefined);
  const alertCreate = vi.fn(async () => ({ present: alertPresent, onDidDismiss: async () => ({ role: confirmationRole }) }));
  const toastCreate = vi.fn(async () => ({ present: vi.fn(async () => undefined) }));

  beforeEach(() => {
    rows = [assigned];
    confirmationRole = 'confirm';
    getMine = vi.fn(() => of(rows));
    pickup = vi.fn(() => {
      const updated = { ...assigned, status: 'picked_up' as const, pickedUpAt: '2026-12-01T16:30:00Z' };
      rows = [updated];
      return of(updated);
    });
    deliver = vi.fn(() => {
      const updated = { ...assigned, status: 'delivered' as const, amountToCollect: null, deliveredAt: '2026-12-01T17:00:00Z' };
      rows = [updated];
      return of(updated);
    });
    TestBed.configureTestingModule({ imports: [CourierMineComponent], providers: [
      provideRouter([]),
      { provide: DeliveriesService, useValue: { getMine, pickup, deliver, mineRefresh$: new Subject<void>() } },
      { provide: AlertController, useValue: { create: alertCreate } },
      { provide: ToastController, useValue: { create: toastCreate } },
    ] });
    fixture = TestBed.createComponent(CourierMineComponent);
    component = fixture.componentInstance;
    alertCreate.mockClear();
    alertPresent.mockClear();
    toastCreate.mockClear();
  });

  it('loads assigned deliveries and displays customer, payment collection and dates', () => {
    fixture.detectChanges();
    const content = fixture.nativeElement.textContent as string;
    expect(getMine).toHaveBeenCalledOnce();
    expect(content).toContain('Alex Customer');
    expect(content).toContain('555-0133');
    expect(content).toContain('Green Kitchen');
    expect(content).toContain('12 Market Street');
    expect(content).toContain('TND11.25');
    expect(content).toContain('Confirm pickup');
    expect(content).not.toContain('Confirm delivery');
  });

  it('confirms pickup, refreshes My Deliveries and shows success', () => {
    fixture.detectChanges();
    component.confirmPickup(assigned);
    expect(pickup).toHaveBeenCalledWith(assigned.id);
    expect(getMine).toHaveBeenCalledTimes(2);
    expect(component.deliveries()[0].status).toBe('picked_up');
    expect(component.successMessage()).toBe('Pickup confirmed.');
  });

  it('asks for confirmation before marking a picked-up delivery delivered', async () => {
    const pickedUp = { ...assigned, status: 'picked_up' as const, pickedUpAt: '2026-12-01T16:30:00Z' };
    rows = [pickedUp];
    fixture.detectChanges();
    expect(component.canPickup(pickedUp)).toBe(false);
    expect(component.canDeliver(pickedUp)).toBe(true);
    await component.confirmDelivery(pickedUp);
    expect(alertCreate).toHaveBeenCalledOnce();
    expect(alertPresent).toHaveBeenCalledOnce();
    expect(deliver).toHaveBeenCalledWith(pickedUp.id);
    expect(component.deliveries()[0].status).toBe('delivered');
    expect(component.successMessage()).toBe('Delivery completed.');
  });

  it('does not deliver when confirmation is cancelled', async () => {
    confirmationRole = 'cancel';
    const pickedUp = { ...assigned, status: 'picked_up' as const };
    rows = [pickedUp];
    fixture.detectChanges();
    await component.confirmDelivery(pickedUp);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('only exposes actions for assigned and picked-up statuses', () => {
    expect(component.canPickup(assigned)).toBe(true);
    expect(component.canDeliver(assigned)).toBe(false);
    const pickedUp = { ...assigned, status: 'picked_up' as const };
    expect(component.canPickup(pickedUp)).toBe(false);
    expect(component.canDeliver(pickedUp)).toBe(true);
    expect(component.canPickup({ ...assigned, status: 'delivered' })).toBe(false);
    expect(component.canDeliver({ ...assigned, status: 'cancelled' })).toBe(false);
  });

  it('surfaces 409 conflicts and 429 rate limit messages from the API', () => {
    pickup.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Pickup is not available yet' } })));
    getMine.mockReturnValueOnce(of([assigned])).mockReturnValueOnce(of([]));
    fixture.detectChanges();
    component.confirmPickup(assigned);
    expect(component.actionErrors()[assigned.id]).toBe('Pickup is not available yet');
    expect(component.listNotice()).toBe('Pickup is not available yet');
    expect(getMine).toHaveBeenCalledTimes(2);
    expect(component.deliveries()).toEqual([]);
    pickup.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 429, error: { message: 'Rate limit reached' } })));
    rows = [assigned];
    component.confirmPickup(assigned);
    expect(component.actionErrors()[assigned.id]).toBe('Rate limit reached');
  });

  it('prevents repeated actions while a 409 refresh is pending and replaces stale delivery data', () => {
    const refresh = new Subject<Delivery[]>();
    getMine.mockReturnValueOnce(of([assigned])).mockReturnValueOnce(refresh);
    pickup.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Already picked up elsewhere' } })));
    fixture.detectChanges();
    component.confirmPickup(assigned);
    expect(component.isBusy(assigned.id)).toBe(true);
    component.confirmPickup(assigned);
    expect(pickup).toHaveBeenCalledOnce();
    const updated = { ...assigned, status: 'picked_up' as const };
    refresh.next([updated]);
    refresh.complete();
    expect(component.isBusy(assigned.id)).toBe(false);
    expect(component.deliveries()).toEqual([updated]);
    expect(component.listNotice()).toBe('Already picked up elsewhere');
  });

  it('renders loading, empty and retryable error states', () => {
    fixture.detectChanges();
    const pending = new Subject<Delivery[]>();
    getMine.mockReturnValueOnce(pending);
    component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Loading your deliveries');
    pending.next([]);
    pending.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('You have no assigned deliveries');
    getMine.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Courier only' } })));
    component.load();
    fixture.detectChanges();
    expect(component.loadError()).toBe('Courier only');
    expect(fixture.nativeElement.textContent).toContain('Try again');
  });
});
