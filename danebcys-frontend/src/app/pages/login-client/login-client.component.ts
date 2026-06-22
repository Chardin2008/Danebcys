import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-login-client',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './login-client.component.html',
  styleUrl: './login-client.component.scss'
})
export class LoginClientComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly route = inject(ActivatedRoute);
  readonly i18n = inject(I18nService);
  readonly redirectAfterAuth = this.route.snapshot.queryParamMap.get('redirect');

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

        if (role === 'vendeur') {
          this.authService.clearSessionOnly();
          this.error.set(this.t('auth.loginClient.sellerUseSellerLogin'));
          this.loading.set(false);
          return;
        }

        if (!user?.emailVerified) {
          const redirect = this.route.snapshot.queryParamMap.get('redirect') || '/account';
          this.router.navigate(['/verify-email'], { queryParams: { redirect } });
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
        this.router.navigateByUrl('/account');
      },
      error: (error: { error?: { error?: string } }) => {
        this.error.set(error.error?.error ?? this.t('auth.error'));
        this.loading.set(false);
      },
      complete: () => this.loading.set(false)
    });
  }
}
