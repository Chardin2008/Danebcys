import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ProductCard } from '../../core/models';
import { AuthService } from '../../services/auth.service';
import { ProductService } from '../../services/product.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-seller-flash-sales-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './seller-flash-sales-page.component.html',
  styleUrl: './seller-flash-sales-page.component.scss'
})
export class SellerFlashSalesPageComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly productService = inject(ProductService);
  private readonly router = inject(Router);
  readonly i18n = inject(I18nService);

  readonly products = signal<ProductCard[]>([]);
  readonly loading = signal(true);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly processingId = signal<string | null>(null);

  readonly durationByProduct = signal<Record<string, number>>({});
  readonly discountByProduct = signal<Record<string, number>>({});

  readonly durationOptions = [
    { value: 6, label: '6 heures' },
    { value: 12, label: '12 heures' },
    { value: 24, label: '24 heures' },
    { value: 48, label: '48 heures' },
    { value: 72, label: '72 heures' },
    { value: 168, label: '7 jours' }
  ];

  ngOnInit(): void {
    if (!this.ensureAccess()) return;
    this.loadProducts();
  }

  private ensureAccess(): boolean {
    if (!this.authService.isAuthenticated()) {
      this.router.navigate(['/login-vendeur'], { queryParams: { redirect: '/seller/flash-sales' } });
      return false;
    }
    if (!this.authService.user()?.emailVerified) {
      this.router.navigate(['/verify-email'], { queryParams: { redirect: '/seller/flash-sales', flow: 'seller' } });
      return false;
    }
    if (this.authService.user()?.role !== 'vendeur') {
      this.router.navigate(['/seller/subscription']);
      return false;
    }
    return true;
  }

  private loadProducts(): void {
    this.loading.set(true);
    this.error.set(null);
    this.productService.getMyAds().subscribe({
      next: (list) => {
        this.products.set(list);
        const dur: Record<string, number> = {};
        const disc: Record<string, number> = {};
        list.forEach((p) => {
          dur[p.productId] = 24;
          disc[p.productId] = p.flashSaleDiscountPercent ?? 10;
        });
        this.durationByProduct.set(dur);
        this.discountByProduct.set(disc);
      },
      error: (err: { error?: { error?: string } }) => this.error.set(err.error?.error ?? 'Erreur chargement'),
      complete: () => this.loading.set(false)
    });
  }

  getDuration(productId: string): number {
    return this.durationByProduct()[productId] ?? 24;
  }

  setDuration(productId: string, hours: number): void {
    this.durationByProduct.update((m) => ({ ...m, [productId]: hours }));
  }

  getDiscount(productId: string): number {
    return this.discountByProduct()[productId] ?? 10;
  }

  setDiscount(productId: string, pct: number): void {
    this.discountByProduct.update((m) => ({ ...m, [productId]: pct }));
  }

  enableFlash(product: ProductCard): void {
    const discount = this.getDiscount(product.productId);
    const duration = this.getDuration(product.productId);
    if (discount < 1 || discount > 90) {
      this.error.set('La réduction doit être entre 1 et 90 %');
      return;
    }
    this.processingId.set(product.productId);
    this.error.set(null);
    this.message.set(null);
    this.productService.enableFlashSale(product.productId, discount, duration).subscribe({
      next: (updated) => {
        this.products.update((list) =>
          list.map((p) => (p.productId === product.productId ? { ...p, ...updated } : p))
        );
        this.message.set('Vente flash activée');
      },
      error: (err: { error?: { error?: string } }) => this.error.set(err.error?.error ?? 'Erreur activation'),
      complete: () => this.processingId.set(null)
    });
  }

  disableFlash(product: ProductCard): void {
    this.processingId.set(product.productId);
    this.error.set(null);
    this.message.set(null);
    this.productService.disableFlashSale(product.productId).subscribe({
      next: (updated) => {
        this.products.update((list) =>
          list.map((p) => (p.productId === product.productId ? { ...p, ...updated } : p))
        );
        this.message.set('Vente flash désactivée');
      },
      error: (err: { error?: { error?: string } }) => this.error.set(err.error?.error ?? 'Erreur désactivation'),
      complete: () => this.processingId.set(null)
    });
  }

  getProductImage(product: ProductCard): string {
    const imgs = product.images;
    if (imgs && imgs.length > 0) return imgs[0];
    return 'https://placehold.co/300x200?text=Produit';
  }

  t(key: string): string {
    return this.i18n.t(key);
  }
}
