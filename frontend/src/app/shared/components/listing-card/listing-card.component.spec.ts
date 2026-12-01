import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import { FavoritesService } from '../../../core/services/favorites.service';
import { Listing } from '../../../models/listing.model';
import { ListingCardComponent } from './listing-card.component';

const listing: Listing = { id: 'offer-1', title: 'Fresh bread', description: 'A loaf', price: 4, originalPrice: 8, pickupTime: '17:00', location: 'Main Road', shopName: 'Daily Bakery', shopCategory: 'pastry' };

describe('ListingCardComponent category badge', () => {
  let fixture: ComponentFixture<ListingCardComponent>;
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ListingCardComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isAuthenticated: () => false } },
        { provide: FavoritesService, useValue: { isFavorite: () => false } },
      ],
    });
    fixture = TestBed.createComponent(ListingCardComponent);
    fixture.componentRef.setInput('listing', listing);
    fixture.detectChanges();
  });

  it('renders a readable label for known shop category values', () => {
    const badge = fixture.nativeElement.querySelector('.listing-card__category');
    expect(badge?.textContent.trim()).toBe('Patisserie');
  });

  it('gracefully omits the badge if category is missing', () => {
    fixture.componentRef.setInput('listing', { ...listing, shopCategory: null });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.listing-card__category')).toBeNull();
  });
});
