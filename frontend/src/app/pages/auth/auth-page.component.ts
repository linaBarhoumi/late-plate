import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { UserRole } from '../../core/models/auth.model';

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './auth-page.component.html',
  styleUrl: './auth-page.component.scss',
})
export class AuthPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly isRegister = computed(() => this.route.snapshot.parent?.data['mode'] === 'register');
  readonly name = signal('');
  readonly email = signal('');
  readonly password = signal('');
  readonly confirmPassword = signal('');
  readonly phone = signal('');
  readonly role = signal<UserRole>('client');
  readonly submitting = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  submit(): void {
    this.message.set('');
    this.error.set('');
    if (this.isRegister() && this.password() !== this.confirmPassword()) {
      this.error.set('Your passwords do not match. Please check both fields.');
      return;
    }
    this.submitting.set(true);
    if (this.isRegister()) {
      this.auth.register({
        email: this.email().trim(), password: this.password(), fullName: this.name().trim(),
        ...(this.phone().trim() ? { phone: this.phone().trim() } : {}), role: this.role(),
      }).subscribe({
        next: () => {
          this.submitting.set(false);
          void this.router.navigate(['/login'], { state: { registrationSuccess: true } });
        },
        error: (error: unknown) => this.handleError(error),
      });
      return;
    }
    this.auth.login({ email: this.email().trim(), password: this.password() }).subscribe({
      next: () => {
        this.submitting.set(false);
        void this.router.navigate(['/home']);
      },
      error: (error: unknown) => this.handleError(error),
    });
  }

  private handleError(error: unknown): void {
    this.submitting.set(false);
    if (!(error instanceof HttpErrorResponse)) {
      this.error.set('Unable to reach Late Plate. Check your connection and try again.');
      return;
    }
    const serverMessage = typeof error.error?.message === 'string' ? error.error.message : '';
    const messageByStatus: Record<number, string> = {
      400: serverMessage || 'Please check the information you entered and try again.',
      401: 'Incorrect email or password. Please try again.',
      403: 'You do not have permission to do that.',
      409: 'An account with this email already exists. Try logging in instead.',
    };
    this.error.set(messageByStatus[error.status] || serverMessage || 'Something went wrong. Please try again.');
  }

  constructor() {
    if (!this.isRegister() && history.state?.registrationSuccess) {
      this.message.set('Your account was created. Log in to continue.');
    }
  }
}
