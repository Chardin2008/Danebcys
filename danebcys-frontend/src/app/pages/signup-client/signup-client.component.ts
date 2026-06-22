import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-signup-client',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './signup-client.component.html',
  styleUrl: './signup-client.component.scss'
})
export class SignupClientComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly i18n = inject(I18nService);

  username = '';
  email = '';
  password = '';
  firstName = '';
  lastName = '';

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  t(key: string): string {
    return this.i18n.t(key);
  }

  submit(): void {
    this.loading.set(true);
    this.error.set(null);

    this.authService
      .signup({
        username: this.username,
        email: this.email,
        password: this.password,
        firstName: this.firstName.trim() || undefined,
        lastName: this.lastName.trim() || undefined,
        role: 'user'
      })
      .subscribe({
        next: () => {
          const redirect = this.route.snapshot.queryParamMap.get('redirect');
          this.router.navigate(['/verify-email'], {
            queryParams: {
              from: 'signup',
              ...(redirect ? { redirect } : {})
            }
          });
        },
        error: (error: { error?: { error?: string } }) => {
          this.error.set(error.error?.error ?? this.t('auth.error'));
          this.loading.set(false);
        },
        complete: () => this.loading.set(false)
      });
  }
}
