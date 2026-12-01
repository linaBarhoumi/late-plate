import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MerchantService, CreateOfferRequest, OfferType, UpdateOfferRequest } from '../../core/services/merchant.service';
import { MerchantOffer, MerchantOfferStatus } from '../../models/merchant-offer.model';
import { Reservation } from '../../models/reservation.model';
import { Shop } from '../../models/shop.model';

interface OfferFormValue {
  shopId: string;
  type: OfferType;
  title: string;
  description: string;
  discountedPrice: string | number;
  originalPrice: string | number;
  quantityAvailable: string | number;
  pickupStart: string;
  pickupEnd: string;
  diet: string;
  imageUrl: string;
}

type OfferFilter = 'all' | MerchantOfferStatus;

const blankForm = (): OfferFormValue => ({
  shopId: '', type: 'surprise_basket', title: '', description: '', discountedPrice: '',
  originalPrice: '', quantityAvailable: '', pickupStart: '', pickupEnd: '', diet: '', imageUrl: '',
});

@Component({
  selector: 'app-merchant-offers',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink],
  templateUrl: './merchant-offers.component.html',
  styleUrl: './merchant-offers.component.scss',
})
export class MerchantOffersComponent {
  private readonly merchantService = inject(MerchantService);
  private offersRequestId = 0;
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly shopsLoading = signal(true);
  readonly shopsError = signal(false);
  readonly shops = signal<Shop[]>([]);
  readonly offers = signal<MerchantOffer[]>([]);
  readonly search = signal('');
  readonly filter = signal<OfferFilter>('all');
  readonly formVisible = signal(false);
  readonly editingOfferId = signal<string | null>(null);
  readonly saving = signal(false);
  readonly editingLoading = signal(false);
  readonly stockEditingUnavailable = signal(false);
  readonly formError = signal('');
  readonly pageNotice = signal('');
  readonly offerToCancel = signal<MerchantOffer | null>(null);
  readonly editingShopName = signal('');
  readonly canceling = signal(false);
  formValue = blankForm();
  readonly filteredOffers = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.offers().filter((offer) => {
      const matchesStatus = this.filter() === 'all' || offer.status === this.filter();
      const matchesText = !query || `${offer.title} ${offer.shopName}`.toLowerCase().includes(query);
      return matchesStatus && matchesText;
    });
  });
  readonly statuses: OfferFilter[] = ['all', 'active', 'sold_out', 'expired', 'cancelled'];

  constructor() { this.load(); }

  load(): void {
    this.loadOffers();
    this.loadShops();
  }

  loadOffers(): void {
    this.loading.set(true);
    this.loadError.set(false);
    const status: MerchantOfferStatus | undefined = this.filter() === 'all'
      ? undefined
      : this.filter() as MerchantOfferStatus;
    const requestId = ++this.offersRequestId;
    this.merchantService.getMyOffers(status).subscribe({
      next: (offers) => {
        if (requestId !== this.offersRequestId) return;
        this.offers.set(offers);
        this.loading.set(false);
      },
      error: () => {
        if (requestId !== this.offersRequestId) return;
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  private loadShops(): void {
    this.shopsLoading.set(true);
    this.shopsError.set(false);
    this.merchantService.getMyShops().subscribe({
      next: (shops) => { this.shops.set(shops); this.shopsLoading.set(false); },
      error: () => { this.shopsError.set(true); this.shopsLoading.set(false); },
    });
  }

  setFilter(value: OfferFilter): void {
    if (this.filter() === value) return;
    this.filter.set(value);
    this.loadOffers();
  }

  startCreate(): void {
    this.formValue = blankForm();
    this.formValue.shopId = this.shops()[0]?.id ?? '';
    this.editingShopName.set('');
    this.stockEditingUnavailable.set(false);
    this.editingOfferId.set(null);
    this.formVisible.set(true);
    this.formError.set('');
    this.pageNotice.set('');
  }

  startEdit(offer: MerchantOffer): void {
    if (this.saving() || this.editingLoading()) return;
    this.stockEditingUnavailable.set(false);
    this.formValue = {
      shopId: offer.shopId,
      type: offer.type as OfferType,
      title: offer.title,
      description: offer.description,
      discountedPrice: String(offer.price),
      originalPrice: String(offer.originalPrice),
      // PATCH quantityAvailable is target total capacity, while the detail
      // response exposes remaining stock. Add all non-cancelled reservations.
      quantityAvailable: '',
      pickupStart: this.toLocalDateTime(offer.pickupStart),
      pickupEnd: this.toLocalDateTime(offer.pickupEnd),
      diet: offer.diet ?? '',
      imageUrl: offer.imageUrl ?? '',
    };
    this.editingShopName.set(offer.shopName);
    this.editingOfferId.set(offer.id);
    this.formVisible.set(true);
    this.formError.set('');
    this.editingLoading.set(true);
    this.merchantService.getIncomingReservations().subscribe({
      next: (reservations) => {
        this.formValue.quantityAvailable = String(offer.quantityAvailable + this.committedFor(offer.id, reservations));
        this.editingLoading.set(false);
      },
      error: () => {
        // Keep other edits available, but omit stock from PATCH to avoid
        // accidentally treating remaining stock as total capacity.
        this.formValue.quantityAvailable = '';
        this.stockEditingUnavailable.set(true);
        this.formError.set('Reservation totals could not be loaded. Other fields remain editable; stock will be left unchanged.');
        this.editingLoading.set(false);
      },
    });
  }

  closeForm(): void {
    this.formVisible.set(false);
    this.editingOfferId.set(null);
    this.formError.set('');
    this.stockEditingUnavailable.set(false);
  }

  save(): void {
    if (this.saving() || this.editingLoading()) return;
    this.formError.set('');
    const values = this.normalizedValues();
    if (typeof values === 'string') { this.formError.set(values); return; }
    this.saving.set(true);
    if (!this.editingOfferId()) {
      const payload: CreateOfferRequest = {
        shopId: values.shopId,
        type: values.type,
        title: values.title,
        description: values.description,
        discountedPrice: values.discountedPrice,
        originalPrice: values.originalPrice,
        quantityAvailable: values.quantityAvailable!,
        pickupStart: values.pickupStart,
        pickupEnd: values.pickupEnd,
        diet: values.diet,
        imageUrl: values.imageUrl,
      };
      this.merchantService.createOffer(payload).subscribe({
        next: () => {
          this.pageNotice.set('Offer created successfully.');
          this.closeForm();
          this.saving.set(false);
          this.loadOffers();
        },
        error: (error: unknown) => this.handleApiError(error),
      });
      return;
    }

    const payload: UpdateOfferRequest = {
      type: values.type,
      title: values.title,
      description: values.description,
      discountedPrice: values.discountedPrice,
      originalPrice: values.originalPrice,
      pickupStart: values.pickupStart,
      pickupEnd: values.pickupEnd,
      diet: values.diet,
      imageUrl: values.imageUrl,
    };
    if (values.quantityAvailable !== null) payload.quantityAvailable = values.quantityAvailable;
    this.merchantService.updateOffer(this.editingOfferId()!, payload).subscribe({
      next: () => {
        this.pageNotice.set('Offer changes saved.');
        this.closeForm();
        this.saving.set(false);
        this.loadOffers();
      },
      error: (error: unknown) => this.handleApiError(error),
    });
  }

  requestCancel(offer: MerchantOffer): void {
    if (!this.canceling() && this.canCancel(offer)) this.offerToCancel.set(offer);
  }

  dismissCancel(): void { this.offerToCancel.set(null); }

  confirmCancel(): void {
    const selected = this.offerToCancel();
    if (!selected || this.canceling()) return;
    const offer = this.offers().find((item) => item.id === selected.id);
    if (!offer || !this.canCancel(offer)) { this.offerToCancel.set(null); return; }
    this.canceling.set(true);
    this.formError.set('');
    this.merchantService.cancelOffer(offer.id).subscribe({
      next: () => {
        this.pageNotice.set('Offer cancelled. Pending and confirmed reservations were handled by the server.');
        this.offerToCancel.set(null);
        this.canceling.set(false);
        this.loadOffers();
      },
      error: (error: unknown) => { this.handleApiError(error); this.canceling.set(false); this.offerToCancel.set(null); },
    });
  }

  canCancel(offer: Pick<MerchantOffer, 'status'>): boolean { return offer.status === 'active' || offer.status === 'sold_out'; }

  statusLabel(status: string): string {
    return status.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
  }

  private normalizedValues(): {
    shopId: string; type: OfferType; title: string; description: string | null;
    discountedPrice: number; originalPrice: number; quantityAvailable: number | null;
    pickupStart: string; pickupEnd: string; diet: string | null; imageUrl: string | null;
  } | string {
    const title = this.formValue.title.trim();
    if (!this.editingOfferId() && !this.shops().some((shop) => shop.id === this.formValue.shopId)) return 'Choose one of your shops.';
    if (!title || title.length > 120 || (this.editingOfferId() && title.length < 2)) return 'Offer title must be between 2 and 120 characters.';
    const discountedPrice = Number(this.formValue.discountedPrice);
    const originalPrice = Number(this.formValue.originalPrice);
    if (!this.hasAtMostThreeDecimals(this.formValue.discountedPrice) || !Number.isFinite(discountedPrice) || discountedPrice < 0.01) return 'Discounted price must be at least 0.01 and use no more than 3 decimal places.';
    if (!this.hasAtMostThreeDecimals(this.formValue.originalPrice) || !Number.isFinite(originalPrice) || originalPrice < 0) return 'Original price must be zero or higher and use no more than 3 decimal places.';
    if (discountedPrice > originalPrice) return 'Discounted price cannot be higher than original price.';
    const rawQuantity = String(this.formValue.quantityAvailable ?? '').trim();
    let quantityAvailable: number | null = null;
    if (rawQuantity) {
      quantityAvailable = Number(rawQuantity);
      if (!Number.isInteger(quantityAvailable) || quantityAvailable <= 0) return 'Total quantity must be a positive whole number.';
    } else if (!this.editingOfferId()) {
      return 'Enter the number of items available.';
    }
    if (this.editingLoading()) return 'Wait for reservation totals to load before saving.';
    const start = new Date(this.formValue.pickupStart);
    const end = new Date(this.formValue.pickupEnd);
    if (!this.formValue.pickupStart || !Number.isFinite(start.getTime()) || start <= new Date()) return 'Pickup start must be in the future.';
    if (!this.formValue.pickupEnd || !Number.isFinite(end.getTime()) || end <= new Date()) return 'Pickup end must be in the future.';
    if (end <= start) return 'Pickup end must be after pickup start.';
    const imageUrl = this.formValue.imageUrl.trim();
    if (imageUrl && !this.isValidUrl(imageUrl)) return 'Enter a valid image URL.';
    return {
      shopId: this.formValue.shopId,
      type: this.formValue.type,
      title,
      description: this.formValue.description.trim() || null,
      discountedPrice,
      originalPrice,
      quantityAvailable,
      pickupStart: start.toISOString(),
      pickupEnd: end.toISOString(),
      diet: this.formValue.diet.trim() || null,
      imageUrl: imageUrl || null,
    };
  }

  private committedFor(offerId: string, reservations: Reservation[]): number {
    return reservations
      .filter((reservation) => reservation.offer.id === offerId && reservation.status !== 'CANCELLED')
      .reduce((total, reservation) => total + reservation.quantity, 0);
  }

  private toLocalDateTime(value: string): string {
    const date = new Date(value);
    const offset = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  }

  private hasAtMostThreeDecimals(value: string | number): boolean {
    const text = String(value).trim();
    return /^\d+(?:\.\d{1,3})?$/.test(text);
  }

  private isValidUrl(value: string): boolean {
    try { const url = new URL(value); return url.protocol === 'http:' || url.protocol === 'https:'; }
    catch { return false; }
  }

  private handleApiError(error: unknown): void {
    const response = error instanceof HttpErrorResponse ? error : null;
    const body = response?.error as { message?: string | string[] } | null;
    const backendMessage = body?.message;
    this.formError.set(Array.isArray(backendMessage)
      ? backendMessage.join(' ')
      : typeof backendMessage === 'string'
        ? backendMessage
        : response?.status === 403
          ? 'You are not allowed to manage this offer or shop.'
          : response?.status === 404
            ? 'The offer or shop could not be found. Refresh the page and try again.'
              : response?.status === 409
              ? 'This stock change conflicts with quantities already reserved or sold.'
              : 'The request could not be completed. Check the offer details and try again.');
    this.saving.set(false);
  }
}
