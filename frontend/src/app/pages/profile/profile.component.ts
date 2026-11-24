import { Component, computed, inject, signal } from '@angular/core';
import { TitleCasePipe } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [TitleCasePipe],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent {
  readonly auth = inject(AuthService);
  readonly loading = signal(!this.auth.user());
  readonly user = this.auth.user;
  readonly displayName = computed(() => this.user()?.fullName?.trim() || 'Name not available');
  readonly initials = computed(() => {
    const name = this.user()?.fullName?.trim();
    if (!name) return '?';
    return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();
  });

  constructor() {
    if (!this.user()) {
      this.auth.restoreSession().subscribe(() => this.loading.set(false));
    }
  }

  logout(): void {
    this.auth.logout();
  }
}
