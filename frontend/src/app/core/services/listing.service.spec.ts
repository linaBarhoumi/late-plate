import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { ListingService } from './listing.service';

describe('ListingService filters', () => {
  let service: ListingService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ListingService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends combined supported query parameters and omits empty values', () => {
    service.getListings({ category: 'bakery', diet: 'vegetarian', type: 'surprise_basket', maxPrice: 5.5, search: 'bread', sort: 'price_desc', lat: 36.8, lng: 10.1 }).subscribe();
    const request = http.expectOne((req) => req.url === `${environment.apiUrl}/listings`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys().sort()).toEqual(['category', 'diet', 'lat', 'lng', 'maxPrice', 'search', 'sort', 'type']);
    expect(request.request.params.get('category')).toBe('bakery');
    expect(request.request.params.get('type')).toBe('surprise_basket');
    expect(request.request.params.get('sort')).toBe('price_desc');
    expect(request.request.params.get('maxPrice')).toBe('5.5');
    request.flush([]);
  });

  it('omits sort and all optional params when nearest/default filters are selected', () => {
    service.getListings({}).subscribe();
    const request = http.expectOne(`${environment.apiUrl}/listings`);
    expect(request.request.params.keys()).toEqual([]);
    request.flush([]);
  });

  it('serializes zero as a real maximum price and omits an empty or null maximum price', () => {
    service.getListings({ maxPrice: 0 }).subscribe();
    const zeroRequest = http.expectOne((req) => req.url === `${environment.apiUrl}/listings`);
    expect(zeroRequest.request.params.get('maxPrice')).toBe('0');
    zeroRequest.flush([]);

    service.getListings({ maxPrice: null }).subscribe();
    const nullRequest = http.expectOne((req) => req.url === `${environment.apiUrl}/listings`);
    expect(nullRequest.request.params.has('maxPrice')).toBe(false);
    nullRequest.flush([]);
  });
});
