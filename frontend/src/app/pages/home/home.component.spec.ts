import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Observable, of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { ListingService } from '../../core/services/listing.service';
import { Listing } from '../../models/listing.model';
import { HomeComponent } from './home.component';

const listings: Listing[] = [1, 2, 3, 4].map((number) => ({
  id: `offer-${number}`,
  title: `Offer ${number}`,
  description: 'A real offer returned by the listing service.',
  price: number,
  originalPrice: number + 2,
  pickupTime: '17:00–19:00',
  location: 'Market Street',
  shopName: 'Neighbourhood Kitchen',
  shopCategory: 'restaurant',
}));

function setup(getListings = vi.fn((): Observable<Listing[]> => of(listings))) {
  TestBed.configureTestingModule({
    imports: [HomeComponent],
    providers: [
      provideRouter([]),
      { provide: ListingService, useValue: { getListings } },
      { provide: AuthService, useValue: { isAuthenticated: () => false } },
      { provide: FavoritesService, useValue: { isFavorite: () => false, toggle: () => of(undefined) } },
    ],
  });
  const fixture = TestBed.createComponent(HomeComponent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, getListings };
}

describe('HomeComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('loads featured offers from ListingService and displays no more than three', () => {
    const { fixture, component, getListings } = setup();

    expect(getListings).toHaveBeenCalledOnce();
    expect(component.featuredListings().map(({ id }) => id)).toEqual(['offer-1', 'offer-2', 'offer-3']);
    expect(fixture.nativeElement.querySelectorAll('app-listing-card')).toHaveLength(3);
    expect(fixture.nativeElement.textContent).toContain('Offer 1');
  });

  it('shows an error and allows retrying when listings fail to load', () => {
    const getListings = vi.fn<() => Observable<Listing[]>>()
      .mockReturnValueOnce(throwError(() => new Error('Service unavailable')))
      .mockReturnValueOnce(of([listings[0]]));
    const { fixture, component } = setup(getListings);

    expect(component.errorMessage()).toContain('could not load');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeTruthy();

    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();

    expect(getListings).toHaveBeenCalledTimes(2);
    expect(component.errorMessage()).toBeNull();
    expect(component.featuredListings()).toEqual([listings[0]]);
  });

  it('shows the empty state when the API has no offers', () => {
    const { fixture } = setup(vi.fn(() => of([])));

    expect(fixture.nativeElement.textContent).toContain('Nothing on the table just yet.');
    expect(fixture.nativeElement.querySelector('a[routerLink="/explore"]')).toBeTruthy();
  });
});
