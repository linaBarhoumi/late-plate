import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Observable, Subject, of, throwError } from 'rxjs';
import { ListingService } from '../../core/services/listing.service';
import { Listing } from '../../models/listing.model';
import { ExploreComponent } from './explore.component';

const result: Listing = { id: 'offer-1', title: 'Fresh bread', description: 'A loaf', price: 4, originalPrice: 8, pickupTime: '17:00', location: 'Main Road', shopName: 'Daily Bakery', shopCategory: 'bakery', type: 'product' };
const originalGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');

function setup(getListings = vi.fn((): Observable<Listing[]> => of([result]))) {
  TestBed.configureTestingModule({
    imports: [ExploreComponent],
    providers: [provideRouter([]), { provide: ListingService, useValue: { getListings } }],
  });
  const fixture = TestBed.createComponent(ExploreComponent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, getListings };
}

describe('ExploreComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    if (originalGeolocation) Object.defineProperty(navigator, 'geolocation', originalGeolocation);
    else Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('loads real listing data through ListingService', () => {
    const { component, getListings } = setup();
    expect(getListings).toHaveBeenCalledWith({});
    expect(component.listings()).toEqual([result]);
  });

  it('debounces search for 300ms and sends it to the backend', () => {
    vi.useFakeTimers();
    const { component, getListings } = setup();
    getListings.mockClear();
    component.onSearchChange('fresh');
    component.onSearchChange('fresh bread');
    vi.advanceTimersByTime(299);
    expect(getListings).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(getListings).toHaveBeenCalledTimes(1);
    expect(getListings).toHaveBeenCalledWith({ search: 'fresh bread' });
  });

  it('submits the current search immediately when the search action is activated', () => {
    vi.useFakeTimers();
    const { fixture, component, getListings } = setup();
    getListings.mockClear();
    component.onSearchChange('sourdough');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.search-enter').click();
    expect(getListings).toHaveBeenCalledTimes(1);
    expect(getListings).toHaveBeenCalledWith({ search: 'sourdough' });
    vi.advanceTimersByTime(300);
    expect(getListings).toHaveBeenCalledTimes(1);
  });

  it('does not let an earlier response replace newer search results', () => {
    vi.useFakeTimers();
    const oldResponse = new Subject<Listing[]>();
    const newResponse = new Subject<Listing[]>();
    const getListings = vi.fn<() => Observable<Listing[]>>()
      .mockReturnValueOnce(oldResponse)
      .mockReturnValueOnce(newResponse);
    const { component } = setup(getListings);
    component.onSearchChange('new search');
    vi.advanceTimersByTime(300);
    newResponse.next([{ ...result, id: 'new' }]);
    oldResponse.next([{ ...result, id: 'old' }]);
    expect(component.listings().map((item) => item.id)).toEqual(['new']);
  });

  it('sends exact category, diet and offer type filters', () => {
    const { component, getListings } = setup();
    component.category.set('bakery');
    component.onFiltersChange();
    expect(getListings).toHaveBeenLastCalledWith({ category: 'bakery' });
    component.diet.set('vegetarian');
    component.offerType.set('surprise_basket');
    component.onFiltersChange();
    expect(getListings).toHaveBeenLastCalledWith({ category: 'bakery', diet: 'vegetarian', type: 'surprise_basket' });
  });

  it('accepts zero as a maximum price and combines it with all other filters', () => {
    const { component, getListings } = setup();
    getListings.mockClear();
    component.maxPrice.set('0');
    component.load();
    expect(component.priceError()).toBe('');
    expect(getListings).toHaveBeenCalledWith({ maxPrice: 0 });
    getListings.mockClear();
    component.category.set('restaurant');
    component.diet.set('halal');
    component.offerType.set('product');
    component.maxPrice.set('9.5');
    component.query.set('meal');
    component.sort.set('price_asc');
    component.location.set({ lat: 36.8, lng: 10.1 });
    component.load();
    expect(getListings).toHaveBeenCalledWith({ category: 'restaurant', diet: 'halal', type: 'product', maxPrice: 9.5, search: 'meal', sort: 'price_asc', lat: 36.8, lng: 10.1 });
  });

  it('normalizes numeric input, keeps offers at the exact price boundary, and clears the restriction', () => {
    const { fixture, component, getListings } = setup();
    getListings.mockClear();
    const input = fixture.nativeElement.querySelector('[aria-label="Maximum price in TND"]') as HTMLInputElement;
    input.value = '4';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(component.maxPrice()).toBe('4');
    expect(getListings).toHaveBeenCalledWith({ maxPrice: 4 });
    expect(component.listings()).toEqual([result]);
    expect(component.activeFilters()).toContainEqual({ key: 'maxPrice', label: 'Up to 4 TND' });

    getListings.mockClear();
    input.value = '';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(component.maxPrice()).toBe('');
    expect(getListings).toHaveBeenCalledWith({});
    expect(component.activeFilters().some((filter) => filter.key === 'maxPrice')).toBe(false);
  });

  it('removes the maximum price when its active filter chip is cleared', () => {
    const { component, getListings } = setup();
    component.maxPrice.set('6.25');
    component.load();
    getListings.mockClear();
    component.removeFilter('maxPrice');
    expect(component.maxPrice()).toBe('');
    expect(getListings).toHaveBeenCalledWith({});
    expect(component.activeFilters()).toEqual([]);
  });

  it.each([
    ['', undefined],
    ['price_asc', 'price_asc'],
    ['price_desc', 'price_desc'],
  ] as const)('omits or sends the valid sort value %s', (selected, expected) => {
    const { component, getListings } = setup();
    component.sort.set(selected);
    component.load();
    expect(getListings).toHaveBeenLastCalledWith(expected ? { sort: expected } : {});
  });

  it('requests location only after click and combines coordinates with current filters', () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) => success({ coords: { latitude: 36.8, longitude: 10.1 } } as GeolocationPosition));
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    const { component, getListings } = setup();
    component.category.set('bakery');
    getListings.mockClear();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    component.enableLocation();
    expect(getCurrentPosition).toHaveBeenCalledOnce();
    expect(getListings).toHaveBeenCalledWith({ category: 'bakery', lat: 36.8, lng: 10.1 });
    component.disableLocation();
    expect(getListings).toHaveBeenLastCalledWith({ category: 'bakery' });
  });

  it('keeps Explore usable when location permission is denied', () => {
    const getCurrentPosition = vi.fn((_success: PositionCallback, error: PositionErrorCallback) => error({ code: 1, message: 'denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError));
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    const { component, getListings } = setup();
    getListings.mockClear();
    component.enableLocation();
    expect(component.location()).toBeNull();
    expect(component.locationMessage()).toContain('permission was denied');
    expect(getListings).not.toHaveBeenCalled();
  });

  it('clears all filters and reloads without parameters', () => {
    const { component, getListings } = setup();
    component.query.set('bread'); component.category.set('bakery'); component.diet.set('vegan');
    component.offerType.set('product'); component.maxPrice.set('4'); component.sort.set('price_desc');
    component.location.set({ lat: 1, lng: 2 });
    component.resetFilters();
    expect(getListings).toHaveBeenLastCalledWith({});
    expect(component.activeFilterCount()).toBe(0);
    expect(component.query()).toBe('');
  });

  it('shows empty and error states and retries failed requests', () => {
    const getListings = vi.fn((): Observable<Listing[]> => of([]));
    const { fixture, component } = setup(getListings);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No offers available right now');
    getListings.mockImplementationOnce(() => throwError(() => new Error('offline')));
    component.load(); fixture.detectChanges();
    expect(component.error()).toContain('Offers did not load');
    getListings.mockImplementation(() => of([result]));
    component.load(); fixture.detectChanges();
    expect(component.error()).toBe('');
    expect(component.listings()).toEqual([result]);
  });
});
