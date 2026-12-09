import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { MerchantService } from '../../core/services/merchant.service';
import { Reservation, ReservationStatus } from '../../models/reservation.model';
import { PickupQrScannerService } from '../../core/services/pickup-qr-scanner.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Capacitor } from '@capacitor/core';
import { ActivatedRoute, Router } from '@angular/router';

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
  private readonly qrScanner = inject(PickupQrScannerService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly reservations = signal<Reservation[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly notice = signal('');
  readonly actionError = signal('');
  readonly filter = signal<ReservationFilter>('ALL');
  readonly busyId = signal<string | null>(null);
  readonly scanState = signal<'idle' | 'starting' | 'scanning' | 'validating'>('idle');
  readonly scannerVisible = signal(false);
  readonly scanError = signal('');
  readonly cameraPermissionDenied = signal(false);
  readonly isBrowser = Capacitor.getPlatform() === 'web';
  readonly filters: { value: ReservationFilter; label: string }[] = [
    { value: 'ALL', label: 'All' },
    { value: 'PENDING', label: 'Pending' },
    { value: 'CONFIRMED', label: 'Confirmed' },
    { value: 'COMPLETED', label: 'Completed' },
    { value: 'CANCELLED', label: 'Cancelled' },
  ];
  readonly visibleReservations = computed(() =>
    this.filter() === 'ALL'
      ? this.reservations()
      : this.reservations().filter((reservation) => reservation.status === this.filter()),
  );

  constructor() {
    this.destroyRef.onDestroy(() => void this.qrScanner.stop());
    this.load();
    const token = this.route.snapshot.fragment;
    if (token) {
      void this.consumePickupToken(token);
    }
  }

  private async consumePickupToken(token: string): Promise<void> {
    const navigated = await this.router.navigateByUrl('/merchant/reservations', { replaceUrl: true });
    if (navigated) this.validatePickupToken(token);
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.merchantService.getIncomingReservations().subscribe({
      next: (reservations) => {
        this.reservations.set(reservations);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('We could not load reservations. Check your connection and try again.');
        this.loading.set(false);
      },
    });
  }

  availableActions(reservation: Reservation): { status: ReservationStatus; label: string; confirm: string }[] {
    if (reservation.status === 'PENDING')
      return [
        { status: 'CONFIRMED', label: 'Confirm reservation', confirm: 'Confirm this reservation?' },
        {
          status: 'CANCELLED',
          label: 'Cancel reservation',
          confirm: 'Cancel this reservation? This will release its quantity if the offer is still available.',
        },
      ];
    if (reservation.status === 'CONFIRMED')
      return [
        {
          status: 'CANCELLED',
          label: 'Cancel reservation',
          confirm: 'Cancel this reservation? This will release its quantity if the offer is still available.',
        },
      ];
    return [];
  }

  async startPickupQrScan(): Promise<void> {
    if (this.scanState() !== 'idle') return;
    this.scanError.set('');
    this.cameraPermissionDenied.set(false);
    this.scanState.set('starting');
    this.scannerVisible.set(true);
    try {
      const result = await this.qrScanner.start(
        (token) => this.validatePickupToken(token),
        () => this.handleScannerFailure(),
      );
      if (this.scanState() !== 'starting') return;
      if (result === 'started') {
        this.scanState.set('scanning');
      } else {
        this.scannerVisible.set(false);
        this.scanState.set('idle');
        if (result === 'permission-denied') {
          this.cameraPermissionDenied.set(!this.isBrowser);
          this.scanError.set(
            this.isBrowser
              ? 'Allow camera access in your browser settings. The site must use HTTPS or localhost.'
              : 'Camera access is off. Allow camera access in app settings to scan pickup codes.',
          );
        } else if (result === 'unsupported') {
          this.scanError.set('QR scanning is not available here. Open the site over HTTPS in a camera-enabled browser, or use the updated Late Plate app.');
        } else if (result === 'busy') {
          this.scanError.set('The scanner is already running. Close it before starting another scan.');
        }
      }
    } catch {
      this.scannerVisible.set(false);
      this.scanState.set('idle');
      this.scanError.set('We could not start the camera. Check camera access and try again.');
    }
  }

  async cancelPickupQrScan(): Promise<void> {
    this.scannerVisible.set(false);
    this.scanState.set('idle');
    await this.qrScanner.stop();
  }

  async openCameraSettings(): Promise<void> {
    try {
      await this.qrScanner.openSettings();
    } catch {
      this.scanError.set('Camera settings could not be opened. Update app permissions in your device settings.');
    }
  }

  private validatePickupToken(token: string): void {
    this.scannerVisible.set(false);
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      this.scanState.set('idle');
      this.scanError.set('That QR code is not a valid Late Plate pickup code. Scan the customer’s pickup QR.');
      return;
    }
    if (this.scanState() === 'validating') return;
    this.scanState.set('validating');
    this.scanError.set('');
    this.merchantService
      .validatePickupQrCode(token)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reservation) => {
          this.reservations.update((items) => items.map((item) => (item.id === reservation.id ? reservation : item)));
          this.notice.set(
            reservation.payment?.status === 'paid'
              ? `Pickup confirmed for reservation ${this.shortId(reservation.id)}. Cash payment is marked paid.`
              : `Pickup confirmed for reservation ${this.shortId(reservation.id)}.`,
          );
          this.scanState.set('idle');
          this.load();
        },
        error: (error: unknown) => {
          this.scanError.set(this.pickupValidationError(error));
          this.scanState.set('idle');
        },
      });
  }

  private handleScannerFailure(): void {
    this.scannerVisible.set(false);
    this.scanState.set('idle');
    this.scanError.set('The camera stopped unexpectedly. You can try scanning again.');
  }

  private pickupValidationError(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return 'We could not validate this code. Please try again.';
    const body = error.error as { message?: string | string[] } | null;
    const responseMessage = Array.isArray(body?.message) ? body.message.join(' ') : (body?.message ?? '');
    switch (error.status) {
      case 400:
        return responseMessage.toLowerCase().includes('retrait')
          ? 'This QR code is for delivery or is not a pickup code.'
          : 'This QR code is invalid. Ask the customer to reveal their Late Plate pickup code.';
      case 401:
      case 403:
        return 'Your merchant session is not authorized to validate pickup codes. Sign in again and retry.';
      case 404:
        return 'This code is not recognized for your shop. Check that it belongs to a reservation at one of your shops.';
      case 409:
        return 'This reservation is not confirmed, or its pickup code has already been used or is no longer active.';
      case 429:
        return 'Too many scan attempts. Wait a moment before trying again.';
      default:
        return error.status === 0 || error.status >= 500
          ? 'Pickup validation is temporarily unavailable. Check your connection and try again.'
          : 'We could not validate this code. Please try again.';
    }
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
        this.actionError.set(
          Array.isArray(message)
            ? message.join(' ')
            : typeof message === 'string'
              ? message
              : response?.status === 400
                ? 'This status change is no longer allowed. The reservation may have changed; refresh the list.'
                : response?.status === 403
                  ? 'You are not allowed to manage this reservation.'
                  : response?.status === 404
                    ? 'This reservation could not be found. Refresh the list.'
                    : 'The reservation could not be updated. Please try again.',
        );
        this.busyId.set(null);
      },
    });
  }

  shortId(id: string): string {
    return id.slice(0, 8).toUpperCase();
  }
  label(status: string): string {
    return status.charAt(0) + status.slice(1).toLowerCase();
  }
  countFor(status: ReservationStatus): number {
    return this.reservations().filter((reservation) => reservation.status === status).length;
  }
}
