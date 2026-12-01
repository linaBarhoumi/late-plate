import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { MerchantService } from '../../core/services/merchant.service';
import { Reservation, ReservationStatus } from '../../models/reservation.model';

type ReservationFilter = 'ALL' | ReservationStatus;

@Component({
  selector: 'app-merchant-reservations',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  templateUrl: './merchant-reservations.component.html',
  styleUrl: './merchant-reservations.component.scss',
})
export class MerchantReservationsComponent {
  private readonly merchantService = inject(MerchantService);
  readonly reservations = signal<Reservation[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly notice = signal('');
  readonly actionError = signal('');
  readonly filter = signal<ReservationFilter>('ALL');
  readonly busyId = signal<string | null>(null);
  readonly filters: { value: ReservationFilter; label: string }[] = [
    { value: 'ALL', label: 'All' },
    { value: 'PENDING', label: 'Pending' },
    { value: 'CONFIRMED', label: 'Confirmed' },
    { value: 'COMPLETED', label: 'Completed' },
    { value: 'CANCELLED', label: 'Cancelled' },
  ];
  readonly visibleReservations = computed(() => this.filter() === 'ALL'
    ? this.reservations()
    : this.reservations().filter((reservation) => reservation.status === this.filter()));

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.merchantService.getIncomingReservations().subscribe({
      next: (reservations) => { this.reservations.set(reservations); this.loading.set(false); },
      error: () => { this.loadError.set('We could not load reservations. Check your connection and try again.'); this.loading.set(false); },
    });
  }

  availableActions(reservation: Reservation): { status: ReservationStatus; label: string; confirm: string }[] {
    if (reservation.status === 'PENDING') return [
      { status: 'CONFIRMED', label: 'Confirm reservation', confirm: 'Confirm this reservation?' },
      { status: 'CANCELLED', label: 'Cancel reservation', confirm: 'Cancel this reservation? This will release its quantity if the offer is still available.' },
    ];
    if (reservation.status === 'CONFIRMED') return [
      ...(reservation.fulfillmentType === 'delivery' ? [] : [{ status: 'COMPLETED' as const, label: 'Mark completed', confirm: 'Mark this reservation as completed?' }]),
      { status: 'CANCELLED', label: 'Cancel reservation', confirm: 'Cancel this reservation? This will release its quantity if the offer is still available.' },
    ];
    return [];
  }

  requestStatusChange(reservation: Reservation, status: ReservationStatus): void {
    const action = this.availableActions(reservation).find((item) => item.status === status);
    if (!action || this.busyId()) return;
    if (!window.confirm(action.confirm)) return;
    this.busyId.set(reservation.id);
    this.actionError.set('');
    this.notice.set('');
    this.merchantService.updateReservationStatus(reservation.id, status).subscribe({
      next: () => {
        this.notice.set(`Reservation ${this.shortId(reservation.id)} updated to ${this.label(status)}.`);
        this.busyId.set(null);
        this.load();
      },
      error: (error: unknown) => {
        const response = error instanceof HttpErrorResponse ? error : null;
        const body = response?.error as { message?: string | string[] } | null;
        const message = body?.message;
        this.actionError.set(Array.isArray(message) ? message.join(' ') : typeof message === 'string' ? message
          : response?.status === 400 ? 'This status change is no longer allowed. The reservation may have changed; refresh the list.'
          : response?.status === 403 ? 'You are not allowed to manage this reservation.'
          : response?.status === 404 ? 'This reservation could not be found. Refresh the list.'
          : 'The reservation could not be updated. Please try again.');
        this.busyId.set(null);
      },
    });
  }

  shortId(id: string): string { return id.slice(0, 8).toUpperCase(); }
  label(status: string): string { return status.charAt(0) + status.slice(1).toLowerCase(); }
  countFor(status: ReservationStatus): number { return this.reservations().filter((reservation) => reservation.status === status).length; }
}
