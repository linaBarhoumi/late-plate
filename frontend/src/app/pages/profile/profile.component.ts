import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TitleCasePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { RouterLink } from '@angular/router';
import { LoyaltyImpactService, PointsData } from '../../core/services/loyalty-impact.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [FormsModule, TitleCasePipe, RouterLink],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent {
  readonly auth = inject(AuthService);
  private readonly impactApi = inject(LoyaltyImpactService);
  readonly pointsSummary = signal<PointsData | null>(null);
  readonly loading = signal(!this.auth.user());
  readonly loadError = signal('');
  readonly user = this.auth.user;
  readonly editing = signal(false);
  readonly savingProfile = signal(false);
  readonly profileError = signal('');
  readonly profileSuccess = signal('');
  readonly fullName = signal('');
  readonly phone = signal('');
  readonly changingPassword = signal(false);
  readonly passwordError = signal('');
  readonly passwordSuccess = signal('');
  readonly currentPassword = signal('');
  readonly newPassword = signal('');
  readonly confirmPassword = signal('');
  readonly displayName = computed(() => this.user()?.fullName?.trim() || 'Name not available');
  readonly initials = computed(() => {
    const name = this.user()?.fullName?.trim();
    if (!name) return '?';
    return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();
  });

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.auth.restoreSession().subscribe({
      next: (user) => {
        this.loading.set(false);
        if (!user) this.loadError.set('We could not load your profile. Please sign in again.');
        else if (user.role === 'client') this.impactApi.getPoints().subscribe({ next: (data) => this.pointsSummary.set(data) });
      },
      error: () => { this.loading.set(false); this.loadError.set('We could not load your profile. Please try again.'); },
    });
  }

  startEdit(): void {
    const user = this.user();
    if (!user || this.savingProfile()) return;
    this.fullName.set(user.fullName ?? '');
    this.phone.set(user.phone ?? '');
    this.profileError.set('');
    this.profileSuccess.set('');
    this.editing.set(true);
  }

  cancelEdit(): void {
    if (this.savingProfile()) return;
    this.editing.set(false);
    this.profileError.set('');
  }

  saveProfile(): void {
    if (this.savingProfile()) return;
    this.profileError.set('');
    this.profileSuccess.set('');
    const fullName = this.fullName().trim();
    const phone = this.phone().trim();
    if (fullName.length < 2 || fullName.length > 100) {
      this.profileError.set('Full name must be between 2 and 100 characters.');
      return;
    }
    if (phone && !/^\+?[0-9 ]{8,15}$/.test(phone)) {
      this.profileError.set('Phone number must contain 8–15 digits or spaces, with an optional leading +.');
      return;
    }
    this.savingProfile.set(true);
    this.auth.updateProfile({ fullName, phone: phone || null }).subscribe({
      next: () => {
        this.savingProfile.set(false);
        this.editing.set(false);
        this.profileSuccess.set('Your profile details have been saved.');
      },
      error: (error: unknown) => {
        this.savingProfile.set(false);
        this.profileError.set(this.apiMessage(error, 'We could not save your profile. Check the details and try again.'));
      },
    });
  }

  savePassword(): void {
    if (this.changingPassword()) return;
    this.passwordError.set('');
    this.passwordSuccess.set('');
    const currentPassword = this.currentPassword();
    const newPassword = this.newPassword();
    const confirmPassword = this.confirmPassword();
    if (!currentPassword) { this.passwordError.set('Enter your current password.'); return; }
    if (newPassword.length < 8 || newPassword.length > 72) {
      this.passwordError.set('New password must be between 8 and 72 characters.');
      return;
    }
    if (newPassword !== confirmPassword) { this.passwordError.set('New password and confirmation do not match.'); return; }
    if (newPassword === currentPassword) { this.passwordError.set('Choose a new password that differs from your current password.'); return; }

    // Keep credentials out of component state as soon as submission starts.
    this.currentPassword.set('');
    this.newPassword.set('');
    this.confirmPassword.set('');
    this.changingPassword.set(true);
    this.auth.changePassword({ currentPassword, newPassword }).subscribe({
      next: () => {
        this.changingPassword.set(false);
        this.passwordSuccess.set('Your password has been changed.');
      },
      error: (error: unknown) => {
        this.changingPassword.set(false);
        this.passwordError.set(this.apiMessage(error, 'We could not change your password. Please try again.'));
      },
    });
  }

  private apiMessage(error: unknown, fallback: string): string {
    if (!(error instanceof HttpErrorResponse)) return fallback;
    const message = (error.error as { message?: unknown } | null)?.message;
    if (typeof message === 'string' && message.trim()) return message;
    if (Array.isArray(message)) return message.filter((part): part is string => typeof part === 'string').join(' ' ) || fallback;
    if (error.status === 401) return 'Your session has expired. Please sign in again.';
    if (error.status === 400) return 'The request was rejected. Check your information and try again.';
    return fallback;
  }

  logout(): void {
    this.auth.logout();
  }
}
