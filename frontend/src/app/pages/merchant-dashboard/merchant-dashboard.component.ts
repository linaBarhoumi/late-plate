import { DatePipe, LowerCasePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { MerchantService } from '../../core/services/merchant.service';
import { Reservation } from '../../models/reservation.model';
import { Shop } from '../../models/shop.model';

@Component({
  selector: 'app-merchant-dashboard',
  standalone: true,
  imports: [DatePipe, LowerCasePipe, RouterLink],
  templateUrl: './merchant-dashboard.component.html',
  styleUrl: './merchant-dashboard.component.scss',
})
export class MerchantDashboardComponent {
  private readonly merchantService = inject(MerchantService);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly shops = signal<Shop[]>([]);
  readonly reservations = signal<Reservation[]>([]);
  readonly shop = computed(() => this.shops()[0] ?? null);
  readonly incomingCount = computed(() => this.reservations().filter(
    (reservation) => reservation.status === 'PENDING' || reservation.status === 'CONFIRMED',
  ).length);
  readonly completedCount = computed(() => this.reservations().filter(
    (reservation) => reservation.status === 'COMPLETED',
  ).length);
  readonly recentReservations = computed(() => this.reservations()
    .filter((reservation) => reservation.status === 'PENDING' || reservation.status === 'CONFIRMED')
    .slice(0, 5));

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    forkJoin({ shops: this.merchantService.getMyShops(), reservations: this.merchantService.getIncomingReservations() })
      .subscribe({
        next: ({ shops, reservations }) => {
          this.shops.set(shops);
          this.reservations.set(reservations);
          this.loading.set(false);
        },
        error: () => { this.error.set(true); this.loading.set(false); },
      });
  }
}
