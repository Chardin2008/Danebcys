import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './verify-email.component.html',
  styleUrl: './verify-email.component.scss'
})
export class VerifyEmailComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly i18n = inject(I18nService);

  code = '';
  readonly loading = signal(false);
  readonly resending = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly loginRoute = this.route.snapshot.queryParamMap.get('flow') === 'seller' ? '/login-vendeur' : '/login-client';

  t(key: string): string {
    return this.i18n.t(key);
  }

  submit(): void {
    if (!this.code.trim()) {
      this.error.set(this.t('auth.verify.requiredCode'));
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.success.set(null);

    this.authService.verifyEmail(this.code.trim()).subscribe({
      next: () => {
        this.success.set(this.t('auth.verify.success'));
        const redirect = this.route.snapshot.queryParamMap.get('redirect') || '/account';
        setTimeout(() => this.router.navigateByUrl(redirect), 700);
      },
      error: (error: { error?: { error?: string } }) => {
        this.error.set(error.error?.error ?? this.t('auth.error'));
        this.loading.set(false);
      },
      complete: () => this.loading.set(false)
    });
  }

  resendCode(): void {
    this.resending.set(true);
    this.error.set(null);
    this.success.set(null);
    this.authService.resendEmailVerificationCode().subscribe({
      next: (res) => this.success.set(res.message || this.t('auth.verify.codeResent')),
      error: (error: { error?: { error?: string } }) => this.error.set(error.error?.error ?? this.t('auth.error')),
      complete: () => this.resending.set(false)
    });
  }
}
