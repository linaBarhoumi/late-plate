
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Listing } from '../../models/listing.model';
import { ListingCardComponent } from '../../shared/components/listing-card/listing-card.component';
import { EditorialSectionHeaderComponent } from '../../shared/components/editorial-section-header/editorial-section-header.component';
import { EditorialRevealDirective } from '../../shared/directives/editorial-reveal.directive';
import { ListingService } from '../../core/services/listing.service';
import { RouterLink } from '@angular/router';
import { ThreeAssetShowcaseComponent } from '../prototypes/asset-showcase/three-asset-showcase.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [EditorialRevealDirective, EditorialSectionHeaderComponent, ListingCardComponent, RouterLink, ThreeAssetShowcaseComponent],
  templateUrl: './home.component.html',
})
export class HomeComponent implements OnInit {
  private readonly listingService = inject(ListingService);

  listings = signal<Listing[]>([]);
  featuredListings = computed(() => this.listings().slice(0, 3));
  isLoading = signal(true);
  errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.loadListings();
  }

  loadListings(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.listingService.getListings().subscribe({
      next: (listings) => {
        this.listings.set(listings);
        this.isLoading.set(false);
      },
      error: () => {
        this.errorMessage.set('We could not load food listings. Please try again.');
        this.isLoading.set(false);
      },
    });
  }
}
