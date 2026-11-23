import { CurrencyPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { Listing } from '../../../models/listing.model';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-listing-card',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './listing-card.component.html',
  styleUrl: './listing-card.component.scss',
})
export class ListingCardComponent {
  readonly listing = input.required<Listing>();
  readonly discountPercent = computed(() => {
    const { price, originalPrice } = this.listing();
    return originalPrice > 0 && originalPrice > price ? Math.round((1 - price / originalPrice) * 100) : 0;
  });
  readonly shopInitial = computed(() => (this.listing().shopName?.trim().charAt(0) || 'L').toUpperCase());
}
