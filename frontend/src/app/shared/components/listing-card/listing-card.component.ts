
import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { FavoritesService } from '../../../core/services/favorites.service';
import { Listing } from '../../../models/listing.model';

@Component({
  selector: 'app-listing-card',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './listing-card.component.html',
  styleUrl: './listing-card.component.scss',
})
export class ListingCardComponent {
  private readonly auth = inject(AuthService);
  private readonly favorites = inject(FavoritesService);
  private readonly router = inject(Router);

  readonly listing = input.required<Listing>();
  readonly appearance = input<'marketplace' | 'editorial' | 'editorial-featured' | 'explore' | 'explore-featured'>('marketplace');
  readonly favoriteLoading = signal(false);
  readonly favoriteError = signal(false);
  readonly failedImageUrl = signal('');
  readonly hasImage = computed(() => {
    const imageUrl = this.listing().imageUrl?.trim() ?? '';
    return !!imageUrl && imageUrl !== this.failedImageUrl();
  });

  readonly isFavorite = computed(() =>
    this.favorites.isFavorite(this.listing().id),
  );

  readonly discountPercent = computed(() => {
    const { price, originalPrice } = this.listing();
    return originalPrice > 0 && originalPrice > price
      ? Math.round((1 - price / originalPrice) * 100)
      : 0;
  });

  readonly shopInitial = computed(() =>
    (this.listing().shopName?.trim().charAt(0) || 'L').toUpperCase(),
  );

  readonly shopCategoryLabel = computed(() => {
    const category = this.listing().shopCategory?.trim();
    if (!category) return '';
    const labels: Record<string, string> = {
      bakery: 'Bakery',
      pastry: 'Patisserie',
      restaurant: 'Restaurant',
      supermarket: 'Supermarket',
    };
    return labels[category.toLocaleLowerCase()] ?? category.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toLocaleUpperCase());
  });

  readonly availabilityLabel = computed(() => {
    const listing = this.listing();
    if (listing.isAvailable === true) return '';
    switch (listing.status) {
      case 'sold_out':
        return 'Sold out';
      case 'expired':
        return 'Expired';
      case 'cancelled':
        return 'Cancelled';
      default:
        return listing.isAvailable === false ? 'Unavailable' : '';
    }
  });

  onImageError(): void {
    const imageUrl = this.listing().imageUrl?.trim();
    if (imageUrl) this.failedImageUrl.set(imageUrl);
  }

  toggleFavorite(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login']);
      return;
    }

    if (this.favoriteLoading()) return;

    this.favoriteError.set(false);
    this.favoriteLoading.set(true);

    this.favorites
      .toggle(this.listing())
      .pipe(finalize(() => this.favoriteLoading.set(false)))
      .subscribe({
        error: (error: unknown) => {
          console.error('Unable to update favorite:', error);
          this.favoriteError.set(true);
        },
      });
  }
}
