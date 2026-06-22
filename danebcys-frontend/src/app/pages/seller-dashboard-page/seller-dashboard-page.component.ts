import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { ProductCard } from '../../core/models';
import { AuthService } from '../../services/auth.service';
import { DashboardService } from '../../services/dashboard.service';
import { I18nService } from '../../services/i18n.service';
import { ProductService } from '../../services/product.service';
import { SubscriptionRecord, SubscriptionService } from '../../services/subscription.service';

@Component({
  selector: 'app-seller-dashboard-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './seller-dashboard-page.component.html',
  styleUrl: './seller-dashboard-page.component.scss'
})
export class SellerDashboardPageComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly productService = inject(ProductService);
  private readonly router = inject(Router);
  private readonly dashboardService = inject(DashboardService);
  private readonly subscriptionService = inject(SubscriptionService);
  readonly i18n = inject(I18nService);

  readonly products = signal<ProductCard[]>([]);
  readonly loading = signal(true);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly discountByProduct = signal<Record<string, number>>({});
  readonly unreadMessages = signal(0);
  readonly totalViews = signal(0);
  readonly averagePrice = signal(0);
  readonly flashActiveCount = signal(0);
  readonly sellerSubscription = signal<SubscriptionRecord | null>(null);

  ngOnInit(): void {
    if (!this.ensureAccess()) {
      return;
    }
    this.loadMyAds();
    this.loadSellerIndicators();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  getProductImage(product: ProductCard): string {
    const firstImage = product.images?.[0];
    return firstImage && firstImage.trim().length > 0
      ? firstImage
      : 'https://placehold.co/600x400?text=Produit';
  }

  setDiscountInput(productId: string, value: number): void {
    this.discountByProduct.update((prev) => ({ ...prev, [productId]: value }));
  }

  getDiscountInput(product: ProductCard): number {
    const fromInput = this.discountByProduct()[product.productId];
    if (Number.isFinite(fromInput)) {
      return fromInput;
    }
    if (product.flashSaleDiscountPercent) {
      return product.flashSaleDiscountPercent;
    }
    return 10;
  }

  enableFlashSale(product: ProductCard): void {
    const discount = Number(this.getDiscountInput(product));
    if (!Number.isInteger(discount) || discount < 1 || discount > 90) {
      this.error.set('La réduction doit être un entier entre 1 et 90.');
      return;
    }

    this.error.set(null);
    this.message.set(null);
    this.productService.enableFlashSale(product.productId, discount).subscribe({
      next: (updatedProduct) => {
        this.products.update((items) =>
          items.map((item) => (item.productId === updatedProduct.productId ? updatedProduct : item))
        );
        this.message.set('Réduction flash enregistrée.');
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || this.t('auth.error'));
      }
    });
  }

  disableFlashSale(productId: string): void {
    this.error.set(null);
    this.message.set(null);
    this.productService.disableFlashSale(productId).subscribe({
      next: (updatedProduct) => {
        this.products.update((items) =>
          items.map((item) => (item.productId === updatedProduct.productId ? updatedProduct : item))
        );
        this.message.set('Réduction flash retirée.');
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || this.t('auth.error'));
      }
    });
  }

  private ensureAccess(): boolean {
    if (!this.authService.isAuthenticated()) {
      this.router.navigate(['/login-vendeur'], { queryParams: { redirect: '/seller/dashboard' } });
      return false;
    }
    if (!this.authService.user()?.emailVerified) {
      this.router.navigate(['/verify-email'], { queryParams: { redirect: '/seller/dashboard' } });
      return false;
    }
    if (this.authService.user()?.role !== 'vendeur') {
      this.router.navigate(['/seller/subscription']);
      return false;
    }
    return true;
  }

  private loadMyAds(): void {
    this.loading.set(true);
    this.error.set(null);
    this.productService.getMyAds().subscribe({
      next: (products) => {
        this.products.set(products);
        this.totalViews.set(products.reduce((sum, product) => sum + (product.viewsCount || 0), 0));
        this.flashActiveCount.set(products.filter((product) => product.isFlashSale).length);
        if (products.length > 0) {
          const totalPrice = products.reduce((sum, product) => sum + Number(product.price || 0), 0);
          this.averagePrice.set(totalPrice / products.length);
        } else {
          this.averagePrice.set(0);
        }
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || this.t('auth.error'));
      },
      complete: () => this.loading.set(false)
    });
  }

  private loadSellerIndicators(): void {
    forkJoin({
      unreadMessages: this.dashboardService.getUnreadMessagesCount().pipe(catchError(() => of(0))),
      subscription: this.subscriptionService.getMySubscription('seller').pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ unreadMessages, subscription }) => {
        this.unreadMessages.set(unreadMessages);
        this.sellerSubscription.set(subscription);
      }
    });
  }
}
