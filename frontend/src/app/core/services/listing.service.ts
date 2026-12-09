import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Listing } from '../../models/listing.model';
import { OfferDetail } from '../../models/offer-detail.model';

export type ListingSort = 'price_asc' | 'price_desc';
export type ListingType = 'surprise_basket' | 'product';

export interface ListingQuery {
  category?: string;
  diet?: string;
  type?: ListingType;
  maxPrice?: number | null;
  search?: string;
  sort?: ListingSort;
  lat?: number;
  lng?: number;
}

@Injectable({ providedIn: 'root' })
export class ListingService {
  private readonly http = inject(HttpClient);
  private readonly listingsUrl = `${environment.apiUrl}/listings`;

  getListings(filters: ListingQuery = {}): Observable<Listing[]> {
    const params: Record<string, string> = {};
    for (const key of ['category', 'diet', 'type', 'maxPrice', 'search', 'sort', 'lat', 'lng'] as const) {
      const value = filters[key];
      if (value !== undefined && value !== null && value !== '') params[key] = String(value);
    }
    return this.http.get<Listing[]>(this.listingsUrl, { params });
  }

  getFlashDeals(): Observable<Listing[]> {
    return this.http.get<Listing[]>(`${this.listingsUrl}/flash-deals`);
  }

  getOffer(id: string): Observable<OfferDetail> {
    return this.http.get<OfferDetail>(`${environment.apiUrl}/offers/${encodeURIComponent(id)}`);
  }
}
