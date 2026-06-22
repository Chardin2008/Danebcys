import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-login-seller',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './login-seller.component.html',
  styleUrl: './login-seller.component.scss'
})
export class LoginSellerComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly i18n = inject(I18nService);

  email = '';
  password = '';
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  t(key: string): string {
    return this.i18n.t(key);
  }

  submit(): void {
    this.loading.set(true);
    this.error.set(null);

    this.authService.login(this.email, this.password).subscribe({
      next: () => {
        const user = this.authService.user();
        const role = (user?.role || 'user').toLowerCase();

        if (role === 'user') {
          this.authService.clearSessionOnly();
          this.error.set(this.t('auth.loginSeller.clientUseClientLogin'));
          this.loading.set(false);
          return;
        }

        if (!user?.emailVerified) {
          const redirect = this.route.snapshot.queryParamMap.get('redirect') || '/seller/dashboard';
          this.router.navigate(['/verify-email'], { queryParams: { redirect, flow: 'seller' } });
          return;
        }

        const redirect = this.route.snapshot.queryParamMap.get('redirect');
        if (redirect) {
          this.router.navigateByUrl(redirect);
          return;
        }

        if (role === 'admin') {
          this.router.navigateByUrl('/admin/dashboard');
          return;
        }
        if (role === 'assistance') {
          this.router.navigateByUrl('/assistance/dashboard');
          return;
        }
        if (role === 'vendeur') {
          this.router.navigateByUrl('/seller/dashboard');
          return;
        }
        this.router.navigateByUrl('/seller/subscription');
      },
      error: (error: { error?: { error?: string } }) => {
        this.error.set(error.error?.error ?? this.t('auth.error'));
        this.loading.set(false);
      },
      complete: () => this.loading.set(false)
    });
  }
}
