import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ListingService } from '../../core/services/listing.service';
import { OfferDetail } from '../../models/offer-detail.model';

@Component({
  selector: 'app-offer-detail',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './offer-detail.component.html',
  styleUrl: './offer-detail.component.scss',
})
export class OfferDetailComponent implements OnInit {
  private readonly listingService = inject(ListingService);
  private readonly route = inject(ActivatedRoute);
  readonly offer = signal<OfferDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly discount = computed(() => {
    const offer = this.offer();
    return offer && offer.originalPrice > 0
      ? Math.round((1 - offer.price / offer.originalPrice) * 100)
      : 0;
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
        this.offer.set(offer);
        this.loading.set(false);
      },
      error: () => {
        this.offer.set(null);
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
