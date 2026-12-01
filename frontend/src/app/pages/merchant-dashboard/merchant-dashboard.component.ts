import { CurrencyPipe, DatePipe, LowerCasePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MerchantService } from '../../core/services/merchant.service';
import { Reservation } from '../../models/reservation.model';
import { Shop } from '../../models/shop.model';
import { EMPTY_MERCHANT_DASHBOARD, MerchantDashboard } from '../../models/merchant-dashboard.model';

@Component({
  selector: 'app-merchant-dashboard',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, LowerCasePipe, RouterLink],
  templateUrl: './merchant-dashboard.component.html',
  styleUrl: './merchant-dashboard.component.scss',
})
export class MerchantDashboardComponent {
  private readonly merchantService = inject(MerchantService);
  private readonly destroyRef = inject(DestroyRef);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly dashboardLoading = signal(true);
  readonly dashboardError = signal(false);
  readonly dashboard = signal<MerchantDashboard>({ ...EMPTY_MERCHANT_DASHBOARD });
  readonly shops = signal<Shop[]>([]);
  readonly reservations = signal<Reservation[]>([]);
  readonly shop = computed(() => this.shops()[0] ?? null);
  readonly recentReservations = computed(() => this.reservations()
    .filter((reservation) => reservation.status === 'PENDING' || reservation.status === 'CONFIRMED')
    .slice(0, 5));

  constructor() {
    this.merchantService.dashboardRefresh$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load());
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.loadDashboard();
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

  loadDashboard(): void {
    this.dashboardLoading.set(true);
    this.dashboardError.set(false);
    this.merchantService.getDashboard().subscribe({
      next: (dashboard) => {
        this.dashboard.set(dashboard);
        this.dashboardLoading.set(false);
      },
      error: () => {
        this.dashboardError.set(true);
        this.dashboardLoading.set(false);
      },
    });
  }
}
