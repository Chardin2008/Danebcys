import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './forgot-password.component.html',
  styleUrl: './forgot-password.component.scss'
})
export class ForgotPasswordComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly i18n = inject(I18nService);

  email = '';
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  t(key: string): string {
    return this.i18n.t(key);
  }

  submit(): void {
    this.loading.set(true);
    this.error.set(null);

    this.authService.forgotPassword(this.email).subscribe({
      next: () => {
        this.router.navigate(['/reset-password'], {
          queryParams: { email: this.email }
        });
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error ?? this.t('auth.error'));
      },
      complete: () => this.loading.set(false)
    });
  }
}
