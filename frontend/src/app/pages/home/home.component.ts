
import { Component, OnInit, inject } from '@angular/core';
import { Listing } from '../../models/listing.model';
import { ListingCardComponent } from '../../shared/components/listing-card/listing-card.component';
import { ListingService } from '../../core/services/listing.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [ListingCardComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
})
export class HomeComponent implements OnInit {
  private readonly listingService = inject(ListingService);

  listings: Listing[] = [];
  isLoading = true;
  errorMessage: string | null = null;

  ngOnInit(): void {
    this.loadListings();
  }

  loadListings(): void {
    this.isLoading = true;
    this.errorMessage = null;

    this.listingService.getListings().subscribe({
      next: (listings) => {
        this.listings = listings;
        this.isLoading = false;
      },
      error: () => {
        this.errorMessage = 'We could not load food listings. Please try again.';
        this.isLoading = false;
      },
    });
  }
}
