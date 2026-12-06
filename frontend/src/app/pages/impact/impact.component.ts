import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import type { ImpactData, PointsData } from '../../core/services/loyalty-impact.service';
import { LoyaltyImpactService } from '../../core/services/loyalty-impact.service';

@Component({
  selector: 'app-impact',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './impact.component.html',
  styleUrl: './impact.component.scss',
})
export class ImpactComponent implements OnInit {
  private readonly api = inject(LoyaltyImpactService);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly impact = signal<ImpactData | null>(null);
  readonly points = signal<PointsData | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);

    forkJoin({ impact: this.api.getImpact(), points: this.api.getPoints() })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ impact, points }) => {
          this.impact.set(impact);
          this.points.set(points);
        },
        error: () => this.error.set(true),
      });
  }

  barHeight(value: number): number {
    const values = this.impact()?.monthly.map((item) => item.mealsSaved) ?? [];
    const maximum = Math.max(1, ...values);
    return Math.max(value ? 8 : 2, Math.round((value / maximum) * 100));
  }

  monthLabel(value: string): string {
    return new Intl.DateTimeFormat('en', {
      month: 'short',
      timeZone: 'UTC',
    }).format(new Date(`${value}-01T00:00:00Z`));
  }
}
