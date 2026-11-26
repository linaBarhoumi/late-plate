import { TestBed } from '@angular/core/testing';
import { AlertController, ToastController } from '@ionic/angular';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { ReservationsService } from '../../core/services/reservations.service';
import { AuthService } from '../../core/services/auth.service';
import { Reservation } from '../../models/reservation.model';
import { ReservationsComponent } from './reservations.component';

describe('ReservationsComponent', () => {
  const items: Reservation[] = [
    {
      id: 'pending-1', quantity: 1, unitPrice: 5, totalPrice: 5, status: 'PENDING', createdAt: '2026-01-01T10:00:00Z',
      client: { id: 'client-1', fullName: 'Client' },
      offer: { id: 'offer-1', title: 'Bag', pickupStart: '2026-01-01T17:00:00Z', pickupEnd: '2026-01-01T19:00:00Z', shop: { id: 'shop-1', name: 'Shop' } },
    },
    {
      id: 'confirmed-1', quantity: 2, unitPrice: 4, totalPrice: 8, status: 'CONFIRMED', createdAt: '2026-01-01T10:00:00Z',
      client: { id: 'client-1', fullName: 'Client' },
      offer: { id: 'offer-2', title: 'Box', pickupStart: '2026-01-01T17:00:00Z', pickupEnd: '2026-01-01T19:00:00Z', shop: { id: 'shop-2', name: 'Shop Two' } },
    },
    {
      id: 'done-1', quantity: 1, unitPrice: 3, totalPrice: 3, status: 'COMPLETED', createdAt: '2026-01-01T10:00:00Z',
      client: { id: 'client-1', fullName: 'Client' },
      offer: { id: 'offer-3', title: 'Bread', pickupStart: '2026-01-01T17:00:00Z', pickupEnd: '2026-01-01T19:00:00Z', shop: { id: 'shop-3', name: 'Shop Three' } },
    },
    {
      id: 'cancelled-1', quantity: 1, unitPrice: 3, totalPrice: 3, status: 'CANCELLED', createdAt: '2026-01-01T10:00:00Z',
      client: { id: 'client-1', fullName: 'Client' },
      offer: { id: 'offer-4', title: 'Fruit', pickupStart: '2026-01-01T17:00:00Z', pickupEnd: '2026-01-01T19:00:00Z', shop: { id: 'shop-4', name: 'Shop Four' } },
    },
  ];

  let component: ReservationsComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ReservationsComponent],
      providers: [
        { provide: ReservationsService, useValue: { loadReservations: () => of(items), cancel: () => of(undefined) } },
        { provide: AuthService, useValue: { user: () => ({ role: 'client' }) } },
        { provide: AlertController, useValue: {} },
        { provide: ToastController, useValue: {} },
      ],
    });
    component = TestBed.createComponent(ReservationsComponent).componentInstance;
    component.reservations.set(items);
  });

  it('groups pending and confirmed reservations as active', () => {
    component.filter.set('active');
    expect(component.filteredReservations().map((item) => item.status)).toEqual(['PENDING', 'CONFIRMED']);
    expect(component.countFor('active')).toBe(2);
  });

  it('separates completed and cancelled history', () => {
    component.filter.set('completed');
    expect(component.filteredReservations().map((item) => item.id)).toEqual(['done-1']);
    component.filter.set('cancelled');
    expect(component.filteredReservations().map((item) => item.id)).toEqual(['cancelled-1']);
  });

  it('only allows pending or confirmed reservations to be cancelled', () => {
    expect(component.isCancelable('PENDING')).toBe(true);
    expect(component.isCancelable('CONFIRMED')).toBe(true);
    expect(component.isCancelable('COMPLETED')).toBe(false);
    expect(component.isCancelable('CANCELLED')).toBe(false);
  });
});
