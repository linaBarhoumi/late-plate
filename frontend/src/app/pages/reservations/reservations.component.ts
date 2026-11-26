import { DatePipe, DecimalPipe, SlicePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ReservationsService } from '../../core/services/reservations.service';
import { Reservation, ReservationStatus } from '../../models/reservation.model';

type ReservationFilter = 'all' | 'active' | 'completed' | 'cancelled';

@Component({
  selector: 'app-reservations',
  standalone: true,
  imports: [DatePipe, DecimalPipe, RouterLink, SlicePipe],
  templateUrl: './reservations.component.html',
  styleUrl: './reservations.component.scss',
})
export class ReservationsComponent implements OnInit {
  private readonly reservationsService = inject(ReservationsService);
  private readonly auth = inject(AuthService);
  private readonly alertController = inject(AlertController);
  private readonly toastController = inject(ToastController);

  readonly reservations = signal<Reservation[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly filter = signal<ReservationFilter>('all');
  readonly cancellingIds = signal<ReadonlySet<string>>(new Set());
  readonly tabs: { key: ReservationFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'completed', label: 'Completed' },
    { key: 'cancelled', label: 'Cancelled' },
  ];

  readonly filteredReservations = computed(() => {
    const currentFilter = this.filter();
    const items = this.reservations();
    if (currentFilter === 'active') {
      return items.filter((item) => item.status === 'PENDING' || item.status === 'CONFIRMED');
    }
    if (currentFilter === 'completed') return items.filter((item) => item.status === 'COMPLETED');
    if (currentFilter === 'cancelled') return items.filter((item) => item.status === 'CANCELLED');
    return items;
  });

  ngOnInit(): void {
    this.loadReservations();
  }

  loadReservations(): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.reservationsService
      .loadReservations()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (items) => this.reservations.set(items),
        error: (error: unknown) => {
          console.error('Unable to load reservations:', error);
          this.loadError.set('We could not load your reservations. Please try again.');
        },
      });
  }

  countFor(filter: ReservationFilter): number {
    if (filter === 'active') return this.reservations().filter((item) => item.status === 'PENDING' || item.status === 'CONFIRMED').length;
    if (filter === 'completed') return this.reservations().filter((item) => item.status === 'COMPLETED').length;
    if (filter === 'cancelled') return this.reservations().filter((item) => item.status === 'CANCELLED').length;
    return this.reservations().length;
  }

  setFilter(filter: ReservationFilter): void {
    this.filter.set(filter);
  }

  isCancelable(status: ReservationStatus): boolean {
    const role = String(this.auth.user()?.role ?? '');
    return (role === 'client' || role === 'admin') && (status === 'PENDING' || status === 'CONFIRMED');
  }

  statusLabel(status: ReservationStatus): string {
    return status.charAt(0) + status.slice(1).toLowerCase();
  }

  async confirmCancellation(reservation: Reservation): Promise<void> {
    if (!this.isCancelable(reservation.status) || this.cancellingIds().has(reservation.id)) return;

    const alert = await this.alertController.create({
      header: 'Cancel reservation?',
      message: `Your reservation for ${reservation.offer.title} will be cancelled.`,
      buttons: [
        { text: 'Keep reservation', role: 'cancel' },
        { text: 'Cancel reservation', role: 'destructive' },
      ],
    });
    await alert.present();
    const result = await alert.onDidDismiss();
    if (result.role === 'destructive') this.cancelReservation(reservation);
  }

  private cancelReservation(reservation: Reservation): void {
    this.cancellingIds.update((ids) => new Set(ids).add(reservation.id));
    this.reservationsService
      .cancel(reservation.id)
      .pipe(finalize(() => this.cancellingIds.update((ids) => {
        const updated = new Set(ids);
        updated.delete(reservation.id);
        return updated;
      })))
      .subscribe({
        next: () => {
          void this.showToast('Reservation cancelled successfully.', 'success');
          this.loadReservations();
        },
        error: (error: unknown) => {
          console.error('Unable to cancel reservation:', error);
          void this.showToast('We could not cancel this reservation. Please try again.', 'danger');
        },
      });
  }

  private async showToast(message: string, color: 'success' | 'danger'): Promise<void> {
    const toast = await this.toastController.create({ message, color, duration: 2800, position: 'top' });
    await toast.present();
  }
}
