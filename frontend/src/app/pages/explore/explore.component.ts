import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ListingService } from '../../core/services/listing.service';
import { Listing } from '../../models/listing.model';
import { ListingCardComponent } from '../../shared/components/listing-card/listing-card.component';

@Component({
  selector: 'app-explore',
  standalone: true,
  imports: [FormsModule, ListingCardComponent],
  templateUrl: './explore.component.html',
  styleUrl: './explore.component.scss',
})
export class ExploreComponent implements OnInit {
  private readonly listingService = inject(ListingService);
  private readonly route = inject(ActivatedRoute);
  readonly listings = signal<Listing[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly query = signal('');
  readonly category = signal('all');
  readonly categories = [
    { value: 'all', label: 'All categories' },
    { value: 'bakeries', label: 'Bakeries' },
    { value: 'restaurants', label: 'Restaurants' },
    { value: 'groceries', label: 'Groceries' },
    { value: 'surprise_basket', label: 'Surprise baskets' },
  ];
  readonly filteredListings = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    const category = this.category();
    return this.listings().filter((listing) => {
      const text = [listing.title, listing.description, listing.shopName, listing.location]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase();
      const matchesSearch = !query || text.includes(query);
      const matchesCategory = category === 'all' || this.matchesCategory(listing, category);
      return matchesSearch && matchesCategory;
    });
  });

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const category = params.get('category') || 'all';
      this.category.set(this.categories.some((item) => item.value === category) ? category : 'all');
    });
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.listingService.getListings().subscribe({
      next: (listings) => {
        this.listings.set(listings);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  private matchesCategory(listing: Listing, category: string): boolean {
    if (category === 'surprise_basket') return listing.type === 'surprise_basket';
    const words: Record<string, string[]> = {
      bakeries: ['bakery', 'bakeries', 'boulangerie', 'pastry', 'patisserie', 'viennoiserie'],
      restaurants: ['restaurant', 'restaurants', 'cafe', 'brasserie', 'diner', 'kitchen'],
      groceries: ['grocery', 'groceries', 'grocer', 'market', 'produce', 'supermarket'],
    };
    const shopCategory = listing.shopCategory?.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
    const categoryWords = shopCategory?.split(/[^a-z0-9]+/).filter(Boolean) ?? [];
    return words[category]?.some((word) => categoryWords.includes(word)) ?? false;
  }
}
