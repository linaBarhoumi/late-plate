import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { ListingService } from '../../core/services/listing.service';
import { Listing } from '../../models/listing.model';
import { ExploreComponent } from './explore.component';

const listings: Listing[] = [
  { id: 'bakery', title: 'Market bread', description: 'Fresh loaf', price: 4, originalPrice: 8, pickupTime: '17:00', location: 'Market Street', shopName: 'Daily Food', shopCategory: 'bakery', type: 'product' },
  { id: 'restaurant', title: 'Bakery-style soup', description: 'Soup meal', price: 6, originalPrice: 9, pickupTime: '18:00', location: 'Main Road', shopName: 'The Kitchen', shopCategory: 'restaurant', type: 'product' },
  { id: 'basket', title: 'Surprise basket', description: '', price: 5, originalPrice: 10, pickupTime: '18:00', location: 'Main Road', shopName: 'Market Shop', shopCategory: 'grocery', type: 'surprise_basket' },
];

describe('ExploreComponent category filtering', () => {
  it('filters shop categories from the API field rather than offer or location text', () => {
    TestBed.configureTestingModule({
      imports: [ExploreComponent],
      providers: [provideRouter([]), { provide: ListingService, useValue: { getListings: vi.fn(() => of(listings)) } }],
    });
    const fixture = TestBed.createComponent(ExploreComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.category.set('bakeries');
    expect(component.filteredListings().map((listing) => listing.id)).toEqual(['bakery']);
    component.category.set('restaurants');
    expect(component.filteredListings().map((listing) => listing.id)).toEqual(['restaurant']);
    component.category.set('groceries');
    expect(component.filteredListings().map((listing) => listing.id)).toEqual(['basket']);
    component.category.set('surprise_basket');
    expect(component.filteredListings().map((listing) => listing.id)).toEqual(['basket']);
  });
});
