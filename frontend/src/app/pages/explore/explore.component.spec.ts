import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Observable, Subject, of, throwError } from 'rxjs';
import { ListingService } from '../../core/services/listing.service';
import { Listing } from '../../models/listing.model';
import { ExploreComponent } from './explore.component';

const result: Listing = { id: 'offer-1', title: 'Fresh bread', description: 'A loaf', price: 4, originalPrice: 8, pickupTime: '17:00', location: 'Main Road', shopName: 'Daily Bakery', shopCategory: 'bakery', type: 'product' };
const originalGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');

function flashListing(pickupEnd: string): Listing {
  return {
    ...result,
    pickupEnd,
    quantityAvailable: 3,
    status: 'active',
    isAvailable: true,
  };
}

function setup(
  getListings: ReturnType<typeof vi.fn> = vi.fn(() => of([result])),
  getFlashDeals: ReturnType<typeof vi.fn> = vi.fn(() => of([])),
) {
  TestBed.configureTestingModule({
    imports: [ExploreComponent],
    providers: [provideRouter([]), { provide: ListingService, useValue: { getListings, getFlashDeals } }],
  });
  const fixture = TestBed.createComponent(ExploreComponent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, getListings, getFlashDeals };
}

describe('ExploreComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    if (originalGeolocation) Object.defineProperty(navigator, 'geolocation', originalGeolocation);
    else Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('loads real listing data through ListingService', () => {
    const { component, getListings, getFlashDeals } = setup();
    expect(getListings).toHaveBeenCalledWith({});
    expect(getFlashDeals).toHaveBeenCalledOnce();
    expect(component.listings()).toEqual([result]);
  });

  it('shows only discounted, active, available deals with a real pickup deadline', () => {
    const now = new Date('2026-12-04T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const eligible = { ...flashListing(new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString()), price: 4.001, originalPrice: 8.001 };
    const getFlashDeals = vi.fn((): Observable<Listing[]> => of([
      eligible,
      { ...eligible, id: 'no-discount', price: eligible.originalPrice },
      { ...eligible, id: 'sold-out', quantityAvailable: 0 },
      { ...eligible, id: 'inactive', status: 'expired' },
      { ...eligible, id: 'unavailable', isAvailable: false },
      { ...eligible, id: 'missing-deadline', pickupEnd: undefined },
      { ...eligible, id: 'expired-deadline', pickupEnd: new Date(now.getTime() - 1).toISOString() },
      { ...eligible, id: 'too-far', pickupEnd: new Date(now.getTime() + 25 * 60 * 60 * 1000).toISOString() },
    ]));
    const { component, fixture } = setup(vi.fn(() => of([])), getFlashDeals);

    expect(component.flashDeals().map((deal) => deal.listing.id)).toEqual(['offer-1']);
    expect(component.flashDeals()[0]).toMatchObject({
      countdown: '02:00:00',
      discountPercent: 50,
      savings: 4,
      endingSoon: true,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.flash-card__action')?.getAttribute('href')).toContain('/offers/offer-1');
    expect(fixture.nativeElement.textContent).toContain('3 available to reserve');
    const displayedPrices = fixture.nativeElement.querySelector('.flash-card__prices')?.textContent;
    expect(displayedPrices).toContain('4.001');
    expect(displayedPrices).toContain('8.001');
  });

  it('rejects malformed deadlines, prices, and quantities', () => {
    const now = new Date('2026-12-04T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const eligible = flashListing(new Date(now.getTime() + 60 * 60 * 1000).toISOString());
    const getFlashDeals = vi.fn((): Observable<Listing[]> => of([
      { ...eligible, id: 'invalid-deadline', pickupEnd: 'not-a-timestamp' },
      { ...eligible, id: 'negative-price', price: -1 },
      { ...eligible, id: 'invalid-price', price: Number.NaN },
      { ...eligible, id: 'invalid-quantity', quantityAvailable: Number.NaN },
    ]));
    const { component } = setup(vi.fn(() => of([])), getFlashDeals);

    expect(component.flashDeals()).toEqual([]);
  });

  it('updates the countdown each second and refreshes listings when a deal expires', () => {
    vi.useFakeTimers();
    const now = new Date('2026-12-04T12:00:00.000Z');
    vi.setSystemTime(now);
    const closingDeal = flashListing(new Date(now.getTime() + 1_000).toISOString());
    const getFlashDeals = vi.fn<() => Observable<Listing[]>>()
      .mockReturnValueOnce(of([closingDeal]))
      .mockReturnValue(of([]));
    const { component, fixture, getListings } = setup(vi.fn(() => of([])), getFlashDeals);

    expect(component.flashDeals()[0].countdown).toBe('00:00:01');
    vi.advanceTimersByTime(1_000);
    fixture.detectChanges();

    expect(getFlashDeals).toHaveBeenCalledTimes(2);
    expect(getListings).toHaveBeenCalledTimes(1);
    expect(component.flashDeals()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('No discounted offers are closing');
  });

  it('refreshes stock periodically and removes deals that are no longer available', () => {
    vi.useFakeTimers();
    const now = new Date('2026-12-04T12:00:00.000Z');
    vi.setSystemTime(now);
    const availableDeal = flashListing(new Date(now.getTime() + 60 * 60 * 1000).toISOString());
    const getFlashDeals = vi.fn<() => Observable<Listing[]>>()
      .mockReturnValueOnce(of([availableDeal]))
      .mockReturnValue(of([]));
    const { component, fixture, getListings } = setup(vi.fn(() => of([])), getFlashDeals);

    expect(component.flashDeals()).toHaveLength(1);
    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();

    expect(getFlashDeals).toHaveBeenCalledTimes(2);
    expect(getListings).toHaveBeenCalledTimes(1);
    expect(component.flashDeals()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('No discounted offers are closing');
  });

  it('hides stale deals after a silent refresh fails and retries availability checks', () => {
    vi.useFakeTimers();
    const now = new Date('2026-12-04T12:00:00.000Z');
    vi.setSystemTime(now);
    const availableDeal = flashListing(new Date(now.getTime() + 60 * 60 * 1000).toISOString());
    const retry = new Subject<Listing[]>();
    const getFlashDeals = vi.fn<() => Observable<Listing[]>>()
      .mockReturnValueOnce(of([availableDeal]))
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValue(retry);
    const { component, fixture } = setup(vi.fn(() => of([])), getFlashDeals);

    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();
    expect(component.flashDeals()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('Current Flash Deals availability could not be confirmed');

    const retryButton = fixture.nativeElement.querySelector('.flash-deals__state button') as HTMLButtonElement;
    retryButton.click();
    fixture.detectChanges();
    expect(retryButton.disabled).toBe(true);
    retry.next([availableDeal]);
    fixture.detectChanges();

    expect(component.flashRefreshError()).toBe('');
    expect(component.flashDeals()).toHaveLength(1);
  });

  it('keeps Flash Deals errors independent from successful Explore requests', () => {
    const getFlashDeals = vi.fn(() => throwError(() => new Error('offline')));
    const { component } = setup(vi.fn(() => of([result])), getFlashDeals);

    expect(component.flashRefreshError()).toContain('Flash Deals could not load');
    component.load();
    expect(component.flashRefreshError()).toContain('Flash Deals could not load');
  });

  it('keeps Flash Deals independent when Explore filters change', () => {
    const now = new Date('2026-12-04T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const availableDeal = flashListing(new Date(now.getTime() + 60 * 60 * 1000).toISOString());
    const getFlashDeals = vi.fn<() => Observable<Listing[]>>(() => of([availableDeal]));
    const getListings = vi.fn(() => of([result]));
    const { component } = setup(getListings, getFlashDeals);

    component.query.set('bread');
    component.category.set('bakery');
    component.diet.set('vegan');
    component.offerType.set('product');
    component.maxPrice.set('5');
    component.load();

    expect(getListings).toHaveBeenLastCalledWith({
      category: 'bakery',
      diet: 'vegan',
      type: 'product',
      maxPrice: 5,
      search: 'bread',
    });
    expect(getFlashDeals).toHaveBeenCalledOnce();
    expect(component.flashDeals().map((deal) => deal.listing.id)).toEqual(['offer-1']);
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
