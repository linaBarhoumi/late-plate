import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ListingQuery, ListingService, ListingSort, ListingType } from '../../core/services/listing.service';
import { Listing } from '../../models/listing.model';
import { ListingCardComponent } from '../../shared/components/listing-card/listing-card.component';
import { EditorialRevealDirective } from '../../shared/directives/editorial-reveal.directive';

type ExploreFilterKey = 'query' | 'category' | 'diet' | 'offerType' | 'maxPrice' | 'sort' | 'location';
interface ActiveExploreFilter { key: ExploreFilterKey; label: string; }

interface FlashDealView {
  listing: Listing;
  deadline: number;
  countdown: string;
  discountPercent: number;
  savings: number;
  endingSoon: boolean;
}

const FLASH_WINDOW_MS = 24 * 60 * 60 * 1000;
const ENDING_SOON_MS = 3 * 60 * 60 * 1000;
const AVAILABILITY_REFRESH_MS = 60 * 1000;
const MAX_FLASH_DEALS = 4;

@Component({
  selector: 'app-explore',
  standalone: true,
  imports: [CurrencyPipe, EditorialRevealDirective, FormsModule, ListingCardComponent, RouterLink],
  templateUrl: './explore.component.html',
  styleUrl: './explore.component.scss',
})
export class ExploreComponent implements OnInit, OnDestroy {
  private readonly listingService = inject(ListingService);
  private readonly route = inject(ActivatedRoute);
  private searchTimer?: ReturnType<typeof setTimeout>;
  private clockTimer?: ReturnType<typeof setInterval>;
  private nextAvailabilityRefreshAt = 0;
  private requestVersion = 0;
  private flashRequestVersion = 0;
  private searchPending = false;

  readonly listings = signal<Listing[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly flashDealListings = signal<Listing[]>([]);
  readonly flashLoading = signal(true);
  readonly flashRefreshError = signal('');
  readonly flashRefreshing = signal(false);
  readonly clockNow = signal(Date.now());
  readonly query = signal('');
  readonly category = signal('');
  readonly diet = signal('');
  readonly offerType = signal<ListingType | ''>('');
  readonly maxPrice = signal('');
  readonly priceError = signal('');
  readonly sort = signal<ListingSort | ''>('');
  readonly location = signal<{ lat: number; lng: number } | null>(null);
  readonly locationMessage = signal('');
  readonly locating = signal(false);
  readonly filtersExpanded = signal(false);

  readonly categories = [
    { value: '', label: 'All categories' },
    { value: 'bakery', label: 'Bakery' },
    { value: 'pastry', label: 'Patisserie' },
    { value: 'restaurant', label: 'Restaurant' },
    { value: 'supermarket', label: 'Supermarket' },
  ];
  readonly diets = [
    { value: '', label: 'All dietary preferences' },
    { value: 'vegetarian', label: 'Vegetarian' },
    { value: 'vegan', label: 'Vegan' },
    { value: 'halal', label: 'Halal' },
  ];

  readonly activeFilters = computed<ActiveExploreFilter[]>(() => {
    const active: ActiveExploreFilter[] = [];
    if (this.query().trim()) active.push({ key: 'query', label: `“${this.query().trim()}”` });
    const category = this.categories.find((item) => item.value === this.category());
    if (category?.value) active.push({ key: 'category', label: category.label });
    const diet = this.diets.find((item) => item.value === this.diet());
    if (diet?.value) active.push({ key: 'diet', label: diet.label });
    if (this.offerType()) active.push({ key: 'offerType', label: this.offerType() === 'surprise_basket' ? 'Surprise basket' : 'Product' });
    if (this.maxPrice().trim()) active.push({ key: 'maxPrice', label: `Up to ${this.maxPrice().trim()} TND` });
    if (this.sort()) active.push({ key: 'sort', label: this.sort() === 'price_asc' ? 'Price: low to high' : 'Price: high to low' });
    if (this.location()) active.push({ key: 'location', label: 'Near me' });
    return active;
  });
  readonly activeFilterCount = computed(() => this.activeFilters().length);
  readonly flashDeals = computed<FlashDealView[]>(() => {
    if (this.flashRefreshError()) return [];
    const now = this.clockNow();
    return this.flashDealListings()
      .filter((listing) => this.isFlashEligible(listing, now))
      .map((listing) => {
        const deadline = Date.parse(listing.pickupEnd!);
        const remaining = Math.max(0, deadline - now);
        return {
          listing,
          deadline,
          countdown: this.formatCountdown(remaining),
          discountPercent: Math.round((1 - listing.price / listing.originalPrice) * 100),
          savings: Math.round((listing.originalPrice - listing.price) * 1_000) / 1_000,
          endingSoon: remaining <= ENDING_SOON_MS,
        };
      })
      .sort((a, b) => a.deadline - b.deadline)
      .slice(0, MAX_FLASH_DEALS);
  });

  ngOnInit(): void {
    if (typeof window !== 'undefined') this.filtersExpanded.set(window.innerWidth > 680);
    this.nextAvailabilityRefreshAt = Date.now() + AVAILABILITY_REFRESH_MS;
    this.clockTimer = setInterval(() => this.updateClock(), 1_000);
    const category = this.route.snapshot.queryParamMap.get('category') ?? '';
    if (category === 'surprise_basket') this.offerType.set('surprise_basket');
    else if (this.categories.some((item) => item.value === category)) this.category.set(category);
    this.load();
    this.loadFlashDeals();
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    if (this.clockTimer) clearInterval(this.clockTimer);
    this.requestVersion++;
    this.flashRequestVersion++;
  }

  onSearchChange(value: string): void {
    this.query.set(value);
    this.searchPending = true;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    // Invalidate an in-flight response immediately, before the debounced call.
    this.requestVersion++;
    this.searchTimer = setTimeout(() => {
      this.searchPending = false;
      this.load();
    }, 300);
  }

  submitSearch(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchPending = false;
    this.load();
  }

  onFiltersChange(): void {
    this.priceError.set('');
    if (this.searchPending) {
      if (this.searchTimer) clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => {
        this.searchPending = false;
        this.load();
      }, 300);
      return;
    }
    this.load();
  }

  onMaxPriceChange(value: string | number | null | undefined): void {
    this.maxPrice.set(value === null || value === undefined ? '' : String(value));
    this.onFiltersChange();
  }

  load(): void {
    const version = ++this.requestVersion;
    const maxPriceText = this.maxPrice().trim();
    let maxPrice: number | undefined;
    if (maxPriceText) {
      maxPrice = Number(maxPriceText);
      if (!Number.isFinite(maxPrice) || maxPrice < 0) {
        this.error.set('');
        this.priceError.set('Enter a maximum price of 0 TND or more.');
        this.loading.set(false);
        return;
      }
    }
    this.priceError.set('');
    const filters: ListingQuery = {
      ...(this.category() ? { category: this.category() } : {}),
      ...(this.diet() ? { diet: this.diet() } : {}),
      ...(this.offerType() ? { type: this.offerType() as ListingType } : {}),
      ...(maxPrice !== undefined ? { maxPrice } : {}),
      ...(this.query().trim() ? { search: this.query().trim() } : {}),
      ...(this.sort() ? { sort: this.sort() as ListingSort } : {}),
      ...(this.location() ? { lat: this.location()!.lat, lng: this.location()!.lng } : {}),
    };
    this.loading.set(true);
    this.error.set('');
    this.listingService.getListings(filters).subscribe({
      next: (listings) => {
        if (version !== this.requestVersion) return;
        this.listings.set(listings);
        this.loading.set(false);
        this.error.set('');
      },
      error: () => {
        if (version !== this.requestVersion) return;
        this.error.set('Offers did not load. Check your connection and try again.');
        this.loading.set(false);
      },
    });
  }

  loadFlashDeals(silent = false): void {
    if (silent && this.flashRefreshing()) return;
    const version = ++this.flashRequestVersion;
    if (silent) {
      this.flashRefreshing.set(true);
    } else {
      this.flashLoading.set(true);
      this.flashRefreshError.set('');
    }

    this.listingService.getFlashDeals().subscribe({
      next: (listings) => {
        if (version !== this.flashRequestVersion) return;
        this.flashDealListings.set(listings);
        this.flashLoading.set(false);
        this.flashRefreshing.set(false);
        this.flashRefreshError.set('');
      },
      error: () => {
        if (version !== this.flashRequestVersion) return;
        this.flashDealListings.set([]);
        this.flashLoading.set(false);
        this.flashRefreshing.set(false);
        this.flashRefreshError.set(silent
          ? 'Current Flash Deals availability could not be confirmed. These deals are temporarily hidden.'
          : 'Flash Deals could not load. Please try again.');
      },
    });
  }

  private updateClock(): void {
    const previous = this.clockNow();
    const now = Date.now();
    const dealExpired = this.flashDealListings().some((listing) => {
      if (!this.hasDiscountAndAvailability(listing)) return false;
      const deadline = Date.parse(listing.pickupEnd ?? '');
      return Number.isFinite(deadline) && deadline > previous && deadline <= now;
    });
    this.clockNow.set(now);
    const pageVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
    const availabilityRefreshDue = pageVisible && now >= this.nextAvailabilityRefreshAt;
    if (availabilityRefreshDue) this.nextAvailabilityRefreshAt = now + AVAILABILITY_REFRESH_MS;
    if (dealExpired || availabilityRefreshDue) this.loadFlashDeals(true);
  }

  private isFlashEligible(listing: Listing, now: number): boolean {
    if (!this.hasDiscountAndAvailability(listing)) return false;
    const deadline = Date.parse(listing.pickupEnd ?? '');
    return Number.isFinite(deadline) && deadline > now && deadline - now <= FLASH_WINDOW_MS;
  }

  private hasDiscountAndAvailability(listing: Listing): boolean {
    return (
      Number.isFinite(listing.originalPrice) &&
      Number.isFinite(listing.price) &&
      listing.originalPrice > 0 &&
      listing.price >= 0 &&
      listing.originalPrice > listing.price &&
      listing.isAvailable === true &&
      listing.status === 'active' &&
      typeof listing.quantityAvailable === 'number' &&
      Number.isFinite(listing.quantityAvailable) &&
      listing.quantityAvailable > 0
    );
  }

  private formatCountdown(milliseconds: number): string {
    const seconds = Math.floor(milliseconds / 1_000);
    const hours = Math.floor(seconds / 3_600);
    const minutes = Math.floor((seconds % 3_600) / 60);
    const remainder = seconds % 60;
    return [hours, minutes, remainder]
      .map((part) => String(part).padStart(2, '0'))
      .join(':');
  }

  resetFilters(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchPending = false;
    this.query.set('');
    this.category.set('');
    this.diet.set('');
    this.offerType.set('');
    this.maxPrice.set('');
    this.sort.set('');
    this.priceError.set('');
    this.location.set(null);
    this.locationMessage.set('');
    this.filtersExpanded.set(false);
    this.load();
  }

  removeFilter(key: ExploreFilterKey): void {
    if (key === 'query') {
      this.onSearchChange('');
      return;
    }
    if (key === 'category') this.category.set('');
    if (key === 'diet') this.diet.set('');
    if (key === 'offerType') this.offerType.set('');
    if (key === 'maxPrice') this.maxPrice.set('');
    if (key === 'sort') this.sort.set('');
    if (key === 'location') {
      this.disableLocation();
      return;
    }
    this.onFiltersChange();
  }

  enableLocation(): void {
    if (this.locating()) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.locationMessage.set('Location is not available in this browser. You can still browse all offers.');
      return;
    }
    this.locating.set(true);
    this.locationMessage.set('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        this.location.set({ lat: coords.latitude, lng: coords.longitude });
        this.locationMessage.set('Showing offers ordered by distance from your location.');
        this.locating.set(false);
        this.load();
      },
      (error: GeolocationPositionError) => {
        this.locating.set(false);
        this.locationMessage.set(error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. Explore remains available without it.'
          : 'We could not get your location. Please try again or continue without it.');
      },
      { enableHighAccuracy: false, maximumAge: 0, timeout: 10000 },
    );
  }

  disableLocation(): void {
    this.location.set(null);
    this.locationMessage.set('Location sorting is off.');
    this.load();
  }

  onFlashImageError(event: Event): void {
    (event.target as HTMLImageElement).hidden = true;
  }
}
