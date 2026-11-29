import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { authInterceptor } from '../auth.interceptor';
import { AuthService } from './auth.service';
import { FavoritesService } from './favorites.service';
import { environment } from '../../../environments/environment';
import { Listing } from '../../models/listing.model';

describe('FavoritesService', () => {
  const offerId = 'd290f1ee-6c54-4b01-90e6-d701748f0851';
  const listing: Listing = {
    id: offerId,
    title: 'Fresh bread bundle',
    description: 'A selection from today.',
    price: 8,
    originalPrice: 16,
    pickupTime: '18:00 - 19:00',
    location: 'Central Market',
    shopName: 'Neighbourhood Bakery',
    shopLogoUrl: null,
    imageUrl: null,
    type: 'product',
    quantityAvailable: 4,
    distanceKm: null,
  };

  let service: FavoritesService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { token: 'test-jwt-token' } },
      ],
    });

    service = TestBed.inject(FavoritesService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('loads favorites with the authenticated API request', () => {
    let result: Listing[] | undefined;
    service.loadFavorites().subscribe((listings) => (result = listings));

    const request = httpTesting.expectOne(`${environment.apiUrl}/favorites`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt-token');

    request.flush([listing]);

    expect(result).toEqual([listing]);
    expect(service.favorites()).toEqual([listing]);
  });

  it('posts the offer UUID when adding a favorite and updates state after success', () => {
    service.add(listing).subscribe();

    const request = httpTesting.expectOne(`${environment.apiUrl}/favorites`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ offerId });
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt-token');
    expect(service.isFavorite(offerId)).toBe(false);

    request.flush({ offerId });

    expect(service.isFavorite(offerId)).toBe(true);
  });

  it('deletes the offer UUID and removes it from state after success', () => {
    service.loadFavorites().subscribe();
    httpTesting.expectOne(`${environment.apiUrl}/favorites`).flush([listing]);

    service.remove(offerId).subscribe();

    const request = httpTesting.expectOne(`${environment.apiUrl}/favorites/${offerId}`);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt-token');
    expect(service.isFavorite(offerId)).toBe(true);

    request.flush(null);

    expect(service.isFavorite(offerId)).toBe(false);
  });

  it('clears the cache and ignores an outstanding response after an account change', () => {
    service.loadFavorites().subscribe();
    const request = httpTesting.expectOne(`${environment.apiUrl}/favorites`);
    service.clearCache();
    request.flush([listing]);
    expect(service.favorites()).toEqual([]);
  });
});
