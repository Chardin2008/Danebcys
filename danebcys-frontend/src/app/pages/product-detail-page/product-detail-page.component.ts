import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductCard } from '../../core/models';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { I18nService } from '../../services/i18n.service';
import { ProductService } from '../../services/product.service';
import { formatSellerPublicLabel } from '../../utils/seller-display';

@Component({
  selector: 'app-product-detail-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './product-detail-page.component.html',
  styleUrl: './product-detail-page.component.scss'
})
export class ProductDetailPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly productService = inject(ProductService);
  private readonly cartService = inject(CartService);
  private readonly titleService = inject(Title);
  readonly authService = inject(AuthService);
  readonly i18n = inject(I18nService);

  readonly product = signal<ProductCard | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly quantity = signal(1);
  readonly selectedImageIndex = signal(0);
  readonly reviews = signal<Array<{ id: string; rating: number; comment?: string; userName?: string; createdAt: string }>>([]);
  readonly reviewsTotal = signal(0);
  readonly reviewEligible = signal<boolean | null>(null);
  readonly reviewSubmitting = signal(false);
  reviewRating = 5;
  reviewComment = '';

  readonly images = computed(() => {
    const p = this.product();
    const title = p?.title ?? 'Produit';
    const fallback = `https://placehold.co/600x400?text=${encodeURIComponent(title.slice(0, 30))}`;
    if (!p?.images?.length) return [fallback];
    const mapped = p.images
      .filter((img) => img?.trim())
      .map((img) => (img.includes('picsum.photos') ? fallback : img));
    return mapped.length > 0 ? mapped : [fallback];
  });

  readonly selectedImage = computed(() => this.images()[this.selectedImageIndex()]);

  readonly reviewsAverage = computed(() => {
    const r = this.reviews();
    if (r.length === 0) return 0;
    return r.reduce((a, b) => a + b.rating, 0) / r.length;
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('Produit non trouvé');
      this.loading.set(false);
      return;
    }

    this.productService.getProduct(id).subscribe({
      next: (p) => {
        this.product.set(p);
        this.error.set(null);
        if (p?.title) {
          this.titleService.setTitle(`${p.title} | DANEBCYS`);
        }
        if (p?.productId) {
          this.loadReviews(p.productId);
          if (this.authService.isAuthenticated()) {
            this.loadReviewEligibility(p.productId);
          } else {
            this.reviewEligible.set(false);
          }
        }
      },
      error: () => {
        this.error.set('Produit non trouvé');
        this.product.set(null);
      },
      complete: () => this.loading.set(false)
    });
  }

  private loadReviews(productId: string): void {
    this.productService.getProductReviews(productId, 1, 10).subscribe({
      next: (r) => {
        this.reviews.set(r.reviews);
        this.reviewsTotal.set(r.pagination.total);
      }
    });
  }

  private loadReviewEligibility(productId: string): void {
    this.reviewEligible.set(null);
    this.productService.getReviewEligibility(productId).subscribe({
      next: (r) => this.reviewEligible.set(r.eligible),
      error: () => this.reviewEligible.set(false)
    });
  }

  submitReview(): void {
    const p = this.product();
    if (!p?.productId || this.reviewRating < 1 || this.reviewRating > 5) return;
    this.reviewSubmitting.set(true);
    this.productService.addReview(p.productId, this.reviewRating, this.reviewComment.trim() || undefined).subscribe({
      next: () => {
        this.reviewComment = '';
        this.reviewRating = 5;
        this.reviewEligible.set(false);
        this.loadReviews(p.productId);
      },
      error: () => {},
      complete: () => this.reviewSubmitting.set(false)
    });
  }

  getProductImageUrl(img: string | undefined, title: string): string {
    if (img && img.trim() && !img.includes('picsum.photos')) {
      return img;
    }
    const safeTitle = encodeURIComponent((title || 'Produit').slice(0, 30));
    return `https://placehold.co/600x400?text=${safeTitle}`;
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  setImageIndex(index: number): void {
    this.selectedImageIndex.set(index);
  }

  setQuantity(value: number): void {
    const q = Math.max(1, Math.min(99, value));
    this.quantity.set(q);
  }

  decQuantity(): void {
    if (this.quantity() > 1) {
      this.quantity.update((q) => q - 1);
    }
  }

  incQuantity(): void {
    if (this.quantity() < this.maxQuantity()) {
      this.quantity.update((q) => q + 1);
    }
  }

  maxQuantity(): number {
    const p = this.product();
    const stock = p?.stock ?? 99;
    return Math.min(99, Math.max(1, stock));
  }

  addToCart(): void {
    const p = this.product();
    if (p) {
      for (let i = 0; i < this.quantity(); i++) {
        this.cartService.addProduct(p);
      }
    }
  }

  buyNow(): void {
    const p = this.product();
    if (p) {
      for (let i = 0; i < this.quantity(); i++) {
        this.cartService.addProduct(p);
      }
      this.router.navigate(['/cart']);
    }
  }

  isBestSeller(): boolean {
    const p = this.product();
    return (p?.viewsCount ?? 0) >= 100;
  }

  boutiqueQueryParams(p: ProductCard): Record<string, string> {
    const nom = p.sellerName?.trim();
    return nom ? { nom } : {};
  }

  /** Libellé vendeur pour lien boutique et « Vendu par » (identique à la page boutique). */
  sellerPublicLabel(p: ProductCard): string {
    return formatSellerPublicLabel(p.sellerName);
  }
}
