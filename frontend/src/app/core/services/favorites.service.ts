
import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Listing } from '../../models/listing.model';

@Injectable({ providedIn: 'root' })
export class FavoritesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl.replace(/\/$/, '')}/favorites`;

  private readonly favoritesSignal = signal<Listing[]>([]);
  private cacheVersion = 0;
  readonly favorites = this.favoritesSignal.asReadonly();

  clearCache(): void {
    this.cacheVersion += 1;
    this.favoritesSignal.set([]);
  }

  loadFavorites(): Observable<Listing[]> {
    // Favorites are scoped to the token sent with this request. Clear any prior
    // account's cached data while the current account's list is being fetched.
    const version = ++this.cacheVersion;
    this.favoritesSignal.set([]);
    return this.http.get<Listing[]>(this.apiUrl).pipe(
      tap((listings) => {
        if (version === this.cacheVersion) this.favoritesSignal.set(listings);
      }),
    );
  }

  isFavorite(listingId: string): boolean {
    return this.favoritesSignal().some((listing) => listing.id === listingId);
  }

  add(listing: Listing): Observable<{ offerId: string }> {
    const version = this.cacheVersion;
    return this.http.post<{ offerId: string }>(this.apiUrl, {
      offerId: listing.id,
    }).pipe(
      tap(() => {
        if (version === this.cacheVersion && !this.isFavorite(listing.id)) {
          this.favoritesSignal.update((listings) => [...listings, listing]);
        }
      }),
    );
  }

  remove(listingId: string): Observable<void> {
    const version = this.cacheVersion;
    return this.http.delete<void>(`${this.apiUrl}/${listingId}`).pipe(
      tap(() => {
        if (version === this.cacheVersion) {
          this.favoritesSignal.update((listings) =>
            listings.filter((listing) => listing.id !== listingId),
          );
        }
      }),
    );
  }

  toggle(listing: Listing): Observable<{ offerId: string } | void> {
    return this.isFavorite(listing.id)
      ? this.remove(listing.id)
      : this.add(listing);
  }
}
