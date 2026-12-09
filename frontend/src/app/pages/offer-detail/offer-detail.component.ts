import { CurrencyPipe, SlicePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ListingService } from '../../core/services/listing.service';
import { CreateReservationResponse, ReservationsService } from '../../core/services/reservations.service';
import { OfferDetail } from '../../models/offer-detail.model';
import { LoyaltyImpactService } from '../../core/services/loyalty-impact.service';

@Component({
  selector: 'app-offer-detail',
  standalone: true,
  imports: [CurrencyPipe, RouterLink, SlicePipe],
  templateUrl: './offer-detail.component.html',
  styleUrl: './offer-detail.component.scss',
})
export class OfferDetailComponent implements OnInit {
  private readonly listingService = inject(ListingService);
  private readonly route = inject(ActivatedRoute);
  private readonly reservationsService = inject(ReservationsService);
  private readonly loyaltyImpact = inject(LoyaltyImpactService);
  private readonly alertController = inject(AlertController);
  private readonly toastController = inject(ToastController);
  readonly auth = inject(AuthService);
  readonly offer = signal<OfferDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  private readonly failedImageUrl = signal<string | null>(null);
  readonly photoUrl = computed(() => {
    const item = this.offer();
    const imageUrl = item?.imageUrl?.trim() || item?.shop.imageUrl?.trim() || '';
    return imageUrl && imageUrl !== this.failedImageUrl() ? imageUrl : null;
  });
  readonly quantity = signal(1);
  readonly reserving = signal(false);
  readonly confirmingReservation = signal(false);
  readonly reservationSuccess = signal<CreateReservationResponse | null>(null);
  readonly bookingError = signal<string | null>(null);
  readonly fulfillmentType = signal<'pickup' | 'delivery'>('pickup');
  readonly paymentMethod = signal<'cash' | 'card'>('cash');
  readonly pointsEstimate = signal<number | null>(null);
  readonly redemption = signal<{ balance: number; pointsPerRedemption: number; discountPerRedemption: number; redeemablePoints: number; maxDiscountTnd: number } | null>(null);
  readonly redeemPoints = signal(false);
  readonly cardPaymentsAvailable = false;
  readonly deliveryAddress = signal('');
  readonly deliveryAddressError = computed(() => {
    if (this.fulfillmentType() !== 'delivery') return null;
    if (!this.deliveryAddress().trim()) return 'Enter a delivery address to continue.';
    if (this.deliveryAddress().length > 255) return 'Delivery address must be 255 characters or fewer.';
    return null;
  });
  readonly basketTotal = computed(() => (this.offer()?.price ?? 0) * this.quantity());
  readonly loyaltyDiscount = computed(() => this.redeemPoints() ? (this.redemption()?.maxDiscountTnd ?? 0) : 0);
  readonly estimatedPayable = computed(() => Math.max(0, this.basketTotal() - this.loyaltyDiscount()));
  readonly discount = computed(() => {
    const offer = this.offer();
    return offer && offer.originalPrice > 0
      ? Math.round((1 - offer.price / offer.originalPrice) * 100)
      : 0;
  });
  readonly availabilityLabel = computed(() => {
    const offer = this.offer();
    if (!offer) return '';
    switch (offer.status) {
      case 'sold_out':
        return 'Sold out';
      case 'expired':
        return 'Expired';
      case 'cancelled':
        return 'Cancelled';
    }
    if (offer.quantityAvailable <= 0) return 'Sold out';
    return offer.isAvailable ? 'Available to reserve' : 'Unavailable';
  });

  readonly isClient = computed(() => this.auth.user()?.role === 'client');
  readonly canReserve = computed(() => {
    const offer = this.offer();
    const quantity = this.quantity();
    return Boolean(
      offer?.isAvailable &&
      offer.quantityAvailable > 0 &&
      this.isClient() &&
      Number.isInteger(quantity) &&
      quantity > 0 &&
      quantity <= offer.quantityAvailable &&
      !this.deliveryAddressError() &&
      !this.reserving() &&
      !this.confirmingReservation(),
    );
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.loading.set(false);
      this.error.set(true);
      return;
    }
    this.loading.set(true);
    this.error.set(false);
    this.listingService.getOffer(id).subscribe({
      next: (offer) => {
        this.failedImageUrl.set(null);
        this.offer.set(offer);
        this.quantity.set(offer.quantityAvailable > 0 ? 1 : 0);
        this.refreshPointsEstimate();
        this.loading.set(false);
      },
      error: () => {
        this.offer.set(null);
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  onPhotoError(): void {
    const imageUrl = this.photoUrl();
    if (imageUrl) this.failedImageUrl.set(imageUrl);
  }

  setQuantity(event: Event, available: number): void {
    const input = event.target as HTMLInputElement;
    const requestedQuantity = input.value === '' ? 0 : input.valueAsNumber;
    const nextQuantity = Number.isFinite(requestedQuantity)
      ? Math.min(requestedQuantity, available)
      : 0;
    this.quantity.set(nextQuantity);
    this.redeemPoints.set(false);
    this.refreshPointsEstimate();
    this.bookingError.set(null);
    this.reservationSuccess.set(null);
    if (requestedQuantity > available) input.value = String(available);
  }

  hasValidQuantity(available: number): boolean {
    const quantity = this.quantity();
    return Number.isInteger(quantity) && quantity > 0 && quantity <= available;
  }

  setFulfillmentType(value: string): void {
    if (value !== 'pickup' && value !== 'delivery') return;
    this.fulfillmentType.set(value);
    this.redeemPoints.set(false);
    this.refreshPointsEstimate();
    this.bookingError.set(null);
    this.reservationSuccess.set(null);
  }

  setPaymentMethod(value: string): void {
    if (value !== 'cash' && value !== 'card') return;
    if (value === 'card' && !this.cardPaymentsAvailable) return;
    this.paymentMethod.set(value);
    this.bookingError.set(null);
    this.reservationSuccess.set(null);
  }

  private refreshPointsEstimate(): void {
    const offer = this.offer();
    if (!offer || !this.isClient() || this.quantity() < 1) { this.pointsEstimate.set(null); return; }
    this.loyaltyImpact.estimate(offer.id, this.quantity(), this.fulfillmentType()).subscribe({
      next: (result) => {
        this.pointsEstimate.set(result.estimatedPoints);
        this.redemption.set(result.redemption);
        if (result.redemption.redeemablePoints === 0) this.redeemPoints.set(false);
      },
      error: () => { this.pointsEstimate.set(null); this.redemption.set(null); this.redeemPoints.set(false); },
    });
  }

  setRedeemPoints(enabled: boolean): void {
    this.redeemPoints.set(enabled && (this.redemption()?.redeemablePoints ?? 0) > 0);
  }

  setDeliveryAddress(value: string): void {
    this.deliveryAddress.set(value);
    this.bookingError.set(null);
    this.reservationSuccess.set(null);
  }

  async reserve(): Promise<void> {
    const offer = this.offer();
    if (!offer || !this.canReserve()) return;

    this.bookingError.set(null);
    this.confirmingReservation.set(true);
    let confirmed = false;
    try {
      const alert = await this.alertController.create({
        header: 'Confirm your reservation',
        message: `Reserve ${this.quantity()} ${this.quantity() === 1 ? 'item' : 'items'} from ${offer.title}?${this.redeemPoints() ? ` Use ${this.redemption()?.redeemablePoints} points for ${this.loyaltyDiscount()} TND off.` : ''} ${this.fulfillmentType() === 'pickup' ? `Pickup: ${offer.pickupTime}.` : 'Delivery to your address.'} Payment: ${this.paymentMethod()}.`,
        buttons: [
          { text: 'Go back', role: 'cancel' },
          { text: 'Confirm reservation', role: 'confirm' },
        ],
      });
      await alert.present();
      const result = await alert.onDidDismiss();
      confirmed = result.role === 'confirm';
    } finally {
      this.confirmingReservation.set(false);
    }
    if (confirmed) this.submitReservation(offer);
  }

  private submitReservation(offer: OfferDetail): void {
    if (!this.canReserve()) return;
    this.reserving.set(true);
    const request = {
      offerId: offer.id,
      quantity: this.quantity(),
      fulfillmentType: this.fulfillmentType(),
      paymentMethod: this.paymentMethod(),
      ...(this.redeemPoints() ? { redeemPoints: true } : {}),
      ...(this.fulfillmentType() === 'delivery' ? { deliveryAddress: this.deliveryAddress().trim() } : {}),
    };
    this.reservationsService
      .create(request)
      .pipe(finalize(() => this.reserving.set(false)))
      .subscribe({
        next: (reservation) => {
          this.reservationSuccess.set(reservation);
          void this.showToast(`Reservation confirmed · ${reservation.id.slice(0, 8)}`, 'success');
          this.load();
        },
        error: (error: unknown) => {
          this.bookingError.set(this.reservationErrorMessage(error));
          void this.showToast(this.bookingError()!, 'danger');
          // A concurrent reservation may have changed stock since this offer was loaded.
          this.load();
        },
      });
  }

  private reservationErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      if (Array.isArray(message) && message.length) return message.join(' ');
      if (typeof message === 'string' && message.trim()) return message;
      if (error.status === 401) return 'Please sign in again to reserve this offer.';
      if (error.status === 403) return 'Only client accounts can reserve offers.';
      if (error.status === 404) return 'This offer is no longer available.';
      if (error.status === 409) return 'This offer is no longer available in the requested quantity.';
      if (error.status === 0) return 'We could not reach the server. Check your connection and try again.';
    }
    return 'We could not complete this reservation. Please try again.';
  }

  private async showToast(message: string, color: 'success' | 'danger'): Promise<void> {
    const toast = await this.toastController.create({ message, color, duration: 3200, position: 'top' });
    await toast.present();
  }
}
