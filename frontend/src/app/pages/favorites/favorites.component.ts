
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { FavoritesService } from '../../core/services/favorites.service';
import { ListingCardComponent } from '../../shared/components/listing-card/listing-card.component';

@Component({
  selector: 'app-favorites',
  standalone: true,
  imports: [ListingCardComponent, RouterLink],
  templateUrl: './favorites.component.html',
  styleUrl: './favorites.component.scss',
})
export class FavoritesComponent implements OnInit {
  readonly favorites = inject(FavoritesService);
  readonly listings = this.favorites.favorites;
  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);

  ngOnInit(): void {
    this.loadFavorites();
  }

  loadFavorites(): void {
    this.isLoading.set(true);
    this.loadError.set(null);

    this.favorites
      .loadFavorites()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        error: (error: unknown) => {
          console.error('Unable to load favorites:', error);
          this.loadError.set('We could not load your favorites. Please try again.');
        },
      });
  }
}
