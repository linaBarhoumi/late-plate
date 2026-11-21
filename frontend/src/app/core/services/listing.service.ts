import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Listing } from '../../models/listing.model';

@Injectable({ providedIn: 'root' })
export class ListingService {
  private readonly http = inject(HttpClient);
  private readonly listingsUrl = `${environment.apiUrl}/listings`;

  getListings(): Observable<Listing[]> {
    return this.http.get<Listing[]>(this.listingsUrl);
  }
}
