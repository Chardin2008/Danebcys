import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-seller-index',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './seller-index.component.html',
  styleUrl: './seller-index.component.scss'
})
export class SellerIndexComponent {
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);
  readonly i18n = inject(I18nService);

  t(key: string): string {
    return this.i18n.t(key);
  }

  startSellerFlow(): void {
    if (!this.authService.isAuthenticated()) {
      this.router.navigate(['/login-vendeur'], {
        queryParams: { redirect: '/seller/subscription' }
      });
      return;
    }

    if (!this.authService.user()?.emailVerified) {
      this.router.navigate(['/verify-email'], {
        queryParams: { redirect: '/seller/subscription', flow: 'seller' }
      });
      return;
    }

    if (this.authService.user()?.role === 'vendeur') {
      this.router.navigate(['/seller/ads']);
      return;
    }

    this.router.navigate(['/seller/subscription']);
  }
}
