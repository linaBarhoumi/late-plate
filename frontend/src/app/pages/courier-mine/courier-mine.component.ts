import { CurrencyPipe, DatePipe, SlicePipe, TitleCasePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AlertController, IonIcon, ToastController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline, arrowForwardOutline, bagCheckOutline, bicycleOutline, callOutline, cardOutline, checkmarkCircleOutline, checkmarkDoneOutline, closeCircleOutline, cloudOfflineOutline, compassOutline, fileTrayOutline, locationOutline, navigateOutline, refreshOutline, storefrontOutline, syncOutline, timeOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { DeliveriesService } from '../../core/services/deliveries.service';
import { Delivery, DeliveryStatus } from '../../models/delivery.model';

@Component({
  selector: 'app-courier-mine',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, IonIcon, RouterLink, SlicePipe, TitleCasePipe],
  templateUrl: './courier-mine.component.html',
  styleUrl: './courier-mine.component.scss',
})
export class CourierMineComponent implements OnInit {
  private readonly deliveriesService = inject(DeliveriesService);
  private readonly alertController = inject(AlertController);
  private readonly toastController = inject(ToastController);
  private readonly destroyRef = inject(DestroyRef);
  readonly deliveries = signal<Delivery[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly actionIds = signal<ReadonlySet<string>>(new Set());
  readonly refreshingIds = signal<ReadonlySet<string>>(new Set());
  readonly actionErrors = signal<Record<string, string>>({});
  readonly successMessage = signal<string | null>(null);
  readonly listNotice = signal<string | null>(null);
  readonly selectedFilter = signal<'all' | 'in_progress' | 'delivered' | 'cancelled'>('all');
  readonly progressSteps: DeliveryStatus[] = ['requested', 'assigned', 'picked_up', 'delivered'];

  constructor() {
    addIcons({ alertCircleOutline, arrowForwardOutline, bagCheckOutline, bicycleOutline, callOutline, cardOutline, checkmarkCircleOutline, checkmarkDoneOutline, closeCircleOutline, cloudOfflineOutline, compassOutline, fileTrayOutline, locationOutline, navigateOutline, refreshOutline, storefrontOutline, syncOutline, timeOutline });
  }

  ngOnInit(): void {
    this.load();
    this.deliveriesService.mineRefresh$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.deliveriesService.getMine().pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (items) => this.deliveries.set(items),
      error: (error: unknown) => this.loadError.set(this.apiError(error)),
    });
  }

  statusLabel(status: DeliveryStatus): string {
    return status.replace('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
  }

  progressIndex(status: DeliveryStatus): number { return this.progressSteps.indexOf(status); }

  filterCount(filter: 'all' | 'in_progress' | 'delivered' | 'cancelled'): number {
    if (filter === 'all') return this.deliveries().length;
    if (filter === 'in_progress') return this.deliveries().filter((delivery) => delivery.status === 'assigned' || delivery.status === 'picked_up').length;
    return this.deliveries().filter((delivery) => delivery.status === filter).length;
  }

  visibleDeliveries(): Delivery[] {
    const filter = this.selectedFilter();
    if (filter === 'all') return this.deliveries();
    if (filter === 'in_progress') return this.deliveries().filter((delivery) => delivery.status === 'assigned' || delivery.status === 'picked_up');
    return this.deliveries().filter((delivery) => delivery.status === filter);
  }

  canPickup(delivery: Delivery): boolean { return delivery.status === 'assigned'; }
  canDeliver(delivery: Delivery): boolean { return delivery.status === 'picked_up'; }
  isBusy(id: string): boolean { return this.actionIds().has(id) || this.refreshingIds().has(id); }

  confirmPickup(delivery: Delivery): void {
    if (!this.canPickup(delivery)) return;
    this.performAction(delivery, 'pickup');
  }

  async confirmDelivery(delivery: Delivery): Promise<void> {
    if (!this.canDeliver(delivery) || this.isBusy(delivery.id)) return;
    const alert = await this.alertController.create({
      header: 'Confirm delivery?',
      message: `Confirm that you handed ${delivery.offerTitle} to the customer?`,
      buttons: [{ text: 'Go back', role: 'cancel' }, { text: 'Confirm delivery', role: 'confirm' }],
    });
    await alert.present();
    const result = await alert.onDidDismiss();
    if (result.role === 'confirm') this.performAction(delivery, 'deliver');
  }

  private performAction(delivery: Delivery, action: 'pickup' | 'deliver'): void {
    if (this.isBusy(delivery.id)) return;
    this.actionIds.update((ids) => new Set(ids).add(delivery.id));
    this.actionErrors.update((errors) => { const next = { ...errors }; delete next[delivery.id]; return next; });
    this.successMessage.set(null);
    const request = action === 'pickup' ? this.deliveriesService.pickup(delivery.id) : this.deliveriesService.deliver(delivery.id);
    request.pipe(finalize(() => this.actionIds.update((ids) => { const next = new Set(ids); next.delete(delivery.id); return next; }))).subscribe({
      next: (updated) => {
        this.deliveries.update((items) => items.map((item) => item.id === updated.id ? updated : item));
        this.successMessage.set(action === 'pickup' ? 'Pickup confirmed.' : 'Delivery completed.');
        void this.showToast(this.successMessage()!, 'success');
        this.load();
      },
      error: (error: unknown) => {
        const message = this.apiError(error);
        this.actionErrors.update((errors) => ({ ...errors, [delivery.id]: message }));
        void this.showToast(message, 'danger');
        if (error instanceof HttpErrorResponse && error.status === 409) this.refreshAfterConflict(delivery.id, message);
      },
    });
  }

  private refreshAfterConflict(id: string, message: string): void {
    this.listNotice.set(message);
    this.deliveries.update((items) => items.filter((item) => item.id !== id));
    this.refreshingIds.update((ids) => new Set(ids).add(id));
    this.loading.set(true);
    this.loadError.set(null);
    this.deliveriesService.getMine().pipe(finalize(() => {
      this.loading.set(false);
      this.refreshingIds.update((ids) => { const next = new Set(ids); next.delete(id); return next; });
    })).subscribe({
      next: (items) => this.deliveries.set(items),
      error: (error: unknown) => { this.deliveries.set([]); this.loadError.set(this.apiError(error)); },
    });
  }

  private apiError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      if (Array.isArray(message) && message.length) return message.join(' ');
      if (typeof message === 'string' && message.trim()) return message;
      if (error.status === 401) return 'Your session has expired. Sign in again.';
      if (error.status === 403) return 'This delivery is assigned to another courier.';
      if (error.status === 404) return 'This delivery could not be found.';
      if (error.status === 409) return 'The delivery status changed. Refresh and try again.';
      if (error.status === 429) return 'Too many requests. Please wait a moment and try again.';
      if (error.status === 400) return 'This action is not valid for the current delivery status.';
      if (error.status === 0) return 'We could not reach the server. Check your connection.';
    }
    return 'The delivery could not be updated. Please try again.';
  }

  private async showToast(message: string, color: 'success' | 'danger'): Promise<void> {
    const toast = await this.toastController.create({ message, color, duration: 3200, position: 'top' });
    await toast.present();
  }
}
