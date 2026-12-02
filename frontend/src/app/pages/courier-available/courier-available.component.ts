import { CurrencyPipe, DatePipe, SlicePipe, TitleCasePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon, ToastController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline, arrowForwardOutline, bicycleOutline, cardOutline, checkmarkCircleOutline, cloudOfflineOutline, compassOutline, locationOutline, navigateOutline, refreshOutline, storefrontOutline, syncOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { DeliveriesService } from '../../core/services/deliveries.service';
import { Delivery } from '../../models/delivery.model';

@Component({
  selector: 'app-courier-available',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, IonIcon, RouterLink, SlicePipe, TitleCasePipe],
  templateUrl: './courier-available.component.html',
  styleUrl: './courier-available.component.scss',
})
export class CourierAvailableComponent implements OnInit {
  private readonly deliveriesService = inject(DeliveriesService);
  private readonly toastController = inject(ToastController);
  readonly deliveries = signal<Delivery[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly acceptingIds = signal<ReadonlySet<string>>(new Set());
  readonly refreshingIds = signal<ReadonlySet<string>>(new Set());
  readonly actionErrors = signal<Record<string, string>>({});
  readonly successMessage = signal<string | null>(null);
  readonly listNotice = signal<string | null>(null);

  constructor() {
    addIcons({ alertCircleOutline, arrowForwardOutline, bicycleOutline, cardOutline, checkmarkCircleOutline, cloudOfflineOutline, compassOutline, locationOutline, navigateOutline, refreshOutline, storefrontOutline, syncOutline });
  }

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.deliveriesService.getAvailable().pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (items) => this.deliveries.set(items),
      error: (error: unknown) => this.loadError.set(this.apiError(error, 'available')),
    });
  }

  accept(delivery: Delivery): void {
    if (this.isBusy(delivery.id)) return;
    this.acceptingIds.update((ids) => new Set(ids).add(delivery.id));
    this.successMessage.set(null);
    this.actionErrors.update((errors) => { const next = { ...errors }; delete next[delivery.id]; return next; });
    this.deliveriesService.accept(delivery.id).pipe(finalize(() => this.acceptingIds.update((ids) => { const next = new Set(ids); next.delete(delivery.id); return next; }))).subscribe({
      next: () => {
        this.deliveries.update((items) => items.filter((item) => item.id !== delivery.id));
        this.successMessage.set('Delivery accepted and added to My Deliveries.');
        this.deliveriesService.notifyMineChanged();
        void this.showToast('Delivery accepted.', 'success');
        this.load();
      },
      error: (error: unknown) => {
        const message = this.apiError(error, 'accept');
        this.actionErrors.update((errors) => ({ ...errors, [delivery.id]: message }));
        void this.showToast(message, 'danger');
        if (error instanceof HttpErrorResponse && error.status === 409) this.refreshAfterConflict(delivery.id, message);
      },
    });
  }

  isBusy(id: string): boolean { return this.acceptingIds().has(id) || this.refreshingIds().has(id); }

  private refreshAfterConflict(id: string, message: string): void {
    this.listNotice.set(message);
    this.deliveries.update((items) => items.filter((item) => item.id !== id));
    this.refreshingIds.update((ids) => new Set(ids).add(id));
    this.loading.set(true);
    this.loadError.set(null);
    this.deliveriesService.getAvailable().pipe(finalize(() => {
      this.loading.set(false);
      this.refreshingIds.update((ids) => { const next = new Set(ids); next.delete(id); return next; });
    })).subscribe({
      next: (items) => this.deliveries.set(items.filter((item) => item.id !== id)),
      error: (error: unknown) => { this.deliveries.set([]); this.loadError.set(this.apiError(error, 'available')); },
    });
  }

  private apiError(error: unknown, action: 'available' | 'accept'): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      if (Array.isArray(message) && message.length) return message.join(' ');
      if (typeof message === 'string' && message.trim()) return message;
      if (error.status === 401) return 'Your session has expired. Sign in again.';
      if (error.status === 403) return 'Courier access is required for this action.';
      if (error.status === 404) return 'This delivery could not be found.';
      if (error.status === 409) return 'Another courier accepted this delivery or it is no longer available.';
      if (error.status === 429) return 'Too many requests. Please wait a moment and try again.';
      if (error.status === 0) return 'We could not reach the server. Check your connection.';
      if (error.status === 400) return 'This delivery can no longer be accepted.';
    }
    return action === 'available' ? 'Available deliveries could not be loaded. Please try again.' : 'This delivery could not be accepted. Please try again.';
  }

  private async showToast(message: string, color: 'success' | 'danger'): Promise<void> {
    const toast = await this.toastController.create({ message, color, duration: 3200, position: 'top' });
    await toast.present();
  }
}
