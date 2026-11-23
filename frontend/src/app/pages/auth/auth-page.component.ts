import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './auth-page.component.html',
  styleUrl: './auth-page.component.scss',
})
export class AuthPageComponent {
  private readonly route = inject(ActivatedRoute);
  readonly isRegister = computed(() => this.route.snapshot.parent?.data['mode'] === 'register');
  readonly name = signal('');
  readonly email = signal('');
  readonly password = signal('');
  readonly confirmPassword = signal('');
  readonly message = signal('');
  readonly error = signal('');

  submit(): void {
    this.message.set('');
    this.error.set('');
    if (this.isRegister() && this.password() !== this.confirmPassword()) {
      this.error.set('Your passwords do not match. Please check both fields.');
      return;
    }
    this.message.set(
      this.isRegister()
        ? 'Your details are valid. Account creation will be available when authentication is connected.'
        : 'Your details are valid. Sign in will be available when authentication is connected.',
    );
  }
}
