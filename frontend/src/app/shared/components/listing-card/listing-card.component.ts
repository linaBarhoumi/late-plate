import { CurrencyPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { Listing } from '../../../models/listing.model';

@Component({
  selector: 'app-listing-card',
  standalone: true,
  imports: [CurrencyPipe],
  templateUrl: './listing-card.component.html',
  styleUrl: './listing-card.component.scss',
})
export class ListingCardComponent {
  readonly listing = input.required<Listing>();
}
