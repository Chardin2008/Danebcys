import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ProductCard } from '../../core/models';
import { CartService } from '../../services/cart.service';
import { I18nService } from '../../services/i18n.service';
import { ProductService } from '../../services/product.service';
import { SELLER_DISPLAY_FALLBACK, formatSellerPublicLabel } from '../../utils/seller-display';

@Component({
  selector: 'app-seller-shop-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './seller-shop-page.component.html',
  styleUrl: './seller-shop-page.component.scss'
})
export class SellerShopPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly productService = inject(ProductService);
  private readonly cartService = inject(CartService);
  private readonly titleService = inject(Title);
  readonly i18n = inject(I18nService);

  readonly products = signal<ProductCard[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  /** Libellé vendeur formaté (vide = inconnu → fallback d’affichage). */
  readonly sellerDisplayName = signal<string>('');
  readonly pagination = signal<{ page: number; pages: number; total: number } | null>(null);
  readonly currentPage = signal(1);
  private sellerId = '';

  ngOnInit(): void {
    this.sellerId = this.route.snapshot.paramMap.get('sellerId')?.trim() ?? '';
    const nomFromQuery = this.route.snapshot.queryParamMap.get('nom')?.trim();
    if (nomFromQuery) {
      const formatted = formatSellerPublicLabel(nomFromQuery);
      if (formatted) this.sellerDisplayName.set(formatted);
    }

    if (!this.sellerId) {
      this.error.set('Boutique introuvable.');
      this.loading.set(false);
      return;
    }

    this.titleService.setTitle('Boutique vendeur | DANEBCYS');
    this.loadPage(1);
  }

  private loadPage(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.productService.getSellerCatalog(this.sellerId, page, 48).subscribe({
      next: ({ products, pagination }) => {
        this.products.set(products);
        this.currentPage.set(pagination.page);
        this.pagination.set({
          page: pagination.page,
          pages: pagination.pages,
          total: pagination.total
        });

        const rawFromProduct = products.find((p) => p.sellerName?.trim())?.sellerName?.trim();
        const formattedFromApi = formatSellerPublicLabel(rawFromProduct);
        if (formattedFromApi) {
          this.sellerDisplayName.set(formattedFromApi);
        }

        const label = this.sellerDisplayName();
        this.titleService.setTitle(
          label ? `Boutique ${label} | DANEBCYS` : 'Boutique vendeur | DANEBCYS'
        );
      },
      error: () => {
        this.error.set('Impossible de charger les annonces de cette boutique.');
        this.products.set([]);
      },
      complete: () => this.loading.set(false)
    });
  }

  goToPage(page: number): void {
    const p = this.pagination();
    if (!p || page < 1 || page > p.pages || page === this.currentPage()) return;
    this.loadPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  getProductImage(product: ProductCard): string {
    const img = product.images?.[0];
    return img?.trim() ? img : 'https://placehold.co/500x300?text=Produit';
  }

  addToCart(product: ProductCard): void {
    this.cartService.addProduct(product);
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  /** Titre « Bienvenue… » : nom formaté ou libellé neutre. */
  sellerHeadingLabel(): string {
    return this.sellerDisplayName() || SELLER_DISPLAY_FALLBACK;
  }
}
