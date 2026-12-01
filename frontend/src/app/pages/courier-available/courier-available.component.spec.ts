import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeliveriesService } from '../../core/services/deliveries.service';
import { Delivery } from '../../models/delivery.model';
import { CourierAvailableComponent } from './courier-available.component';

const available: Delivery = {
  id: 'delivery-available', status: 'requested', deliveryAddress: '12 Market Street', deliveryFee: 1.25,
  reservationId: 'reservation-1', quantity: 2, offerTitle: 'Bakery box', pickupStart: '2026-12-01T16:00:00Z', pickupEnd: '2026-12-01T18:00:00Z',
  shopId: 'shop-1', shopName: 'Green Bakery', shopAddress: '2 Market Street', paymentMethod: 'cash', amountToCollect: 11.25,
  clientName: null, clientPhone: null, createdAt: '2026-12-01T12:00:00Z', pickedUpAt: null, deliveredAt: null,
};

describe('CourierAvailableComponent', () => {
  let fixture: ComponentFixture<CourierAvailableComponent>;
  let component: CourierAvailableComponent;
  let getAvailable: ReturnType<typeof vi.fn>;
  let accept: ReturnType<typeof vi.fn>;
  let notifyMineChanged: ReturnType<typeof vi.fn>;
  let availableItems: Delivery[];
  const toastCreate = vi.fn(async () => ({ present: vi.fn(async () => undefined) }));

  beforeEach(() => {
    availableItems = [available];
    getAvailable = vi.fn(() => of(availableItems));
    accept = vi.fn(() => of({ ...available, status: 'assigned' as const, clientName: 'Customer', clientPhone: '555-0100' }));
    notifyMineChanged = vi.fn();
    TestBed.configureTestingModule({ imports: [CourierAvailableComponent], providers: [
      provideRouter([]),
      { provide: DeliveriesService, useValue: { getAvailable, accept, notifyMineChanged } },
      { provide: ToastController, useValue: { create: toastCreate } },
    ] });
    fixture = TestBed.createComponent(CourierAvailableComponent);
    component = fixture.componentInstance;
    toastCreate.mockClear();
  });

  it('loads available deliveries and displays server fields without customer details', () => {
    fixture.detectChanges();
    const content = fixture.nativeElement.textContent as string;
    expect(getAvailable).toHaveBeenCalledOnce();
    expect(content).toContain('Bakery box');
    expect(content).toContain('2 Market Street');
    expect(content).toContain('12 Market Street');
    expect(content).toContain('TND1.25');
    expect(content).toContain('TND11.25');
    expect(content).not.toContain('Customer');
    expect(content).not.toContain('555-0100');
  });

  it('accepts once, removes the delivery and notifies My Deliveries', () => {
    fixture.detectChanges();
    availableItems = [];
    component.accept(available);
    expect(accept).toHaveBeenCalledOnce();
    expect(accept).toHaveBeenCalledWith(available.id);
    expect(notifyMineChanged).toHaveBeenCalledOnce();
    expect(component.deliveries().some((item) => item.id === available.id)).toBe(false);
    expect(getAvailable).toHaveBeenCalledTimes(2);
  });

  it('prevents duplicate accept requests while the first is pending', () => {
    const pending = new Subject<Delivery>();
    accept.mockReturnValue(pending);
    fixture.detectChanges();
    component.accept(available);
    component.accept(available);
    expect(accept).toHaveBeenCalledOnce();
    expect(component.acceptingIds().has(available.id)).toBe(true);
    pending.next({ ...available, status: 'assigned' });
    pending.complete();
  });

  it('shows the backend 409 conflict message', () => {
    accept.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Already accepted by another courier' } })));
    fixture.detectChanges();
    component.accept(available);
    expect(component.actionErrors()[available.id]).toBe('Already accepted by another courier');
    expect(component.listNotice()).toBe('Already accepted by another courier');
    expect(getAvailable).toHaveBeenCalledTimes(2);
    expect(component.deliveries().some((item) => item.id === available.id)).toBe(false);
  });

  it('locks a conflicted delivery while the refreshed list is loading', () => {
    const pendingRefresh = new Subject<Delivery[]>();
    getAvailable.mockReturnValueOnce(of([available])).mockReturnValueOnce(pendingRefresh);
    accept.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Taken' } })));
    fixture.detectChanges();
    component.accept(available);
    expect(component.isBusy(available.id)).toBe(true);
    component.accept(available);
    expect(accept).toHaveBeenCalledOnce();
    pendingRefresh.next([]);
    pendingRefresh.complete();
    expect(component.isBusy(available.id)).toBe(false);
  });

  it('renders loading, empty and retryable error states', () => {
    fixture.detectChanges();
    const pending = new Subject<Delivery[]>();
    getAvailable.mockReturnValueOnce(pending);
    component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Loading available deliveries');
    pending.next([]);
    pending.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No deliveries available right now');
    getAvailable.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 429, error: { message: 'Slow down' } })));
    component.load();
    fixture.detectChanges();
    expect(component.loadError()).toBe('Slow down');
    expect(fixture.nativeElement.textContent).toContain('Try again');
  });
});
