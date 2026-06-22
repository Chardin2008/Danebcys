import { ChangeDetectionStrategy, Component, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { CartService } from '../../services/cart.service';
import { ProductService } from '../../services/product.service';
import { FavoritesService } from '../../services/favorites.service';
import { AuthService } from '../../services/auth.service';
import { ProductCard } from '../../core/models';
import { I18nService } from '../../services/i18n.service';
import { catchError, forkJoin, of } from 'rxjs';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink
  ],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomeComponent implements OnInit {
  private readonly cartService = inject(CartService);
  private readonly productService = inject(ProductService);
  private readonly favoritesService = inject(FavoritesService);
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly i18n = inject(I18nService);
  /** Page de vente officielle EA SPORTS FC 26 uniquement */
  private readonly fc26BuyUrl = 'https://www.ea.com/fr/games/ea-sports-fc/fc-26/buy';

  readonly trendingProducts = signal<ProductCard[]>([]);
  readonly bestSellingProducts = signal<ProductCard[]>([]);
  readonly flashSaleProducts = signal<ProductCard[]>([]);
  readonly miniPriceProducts = signal<ProductCard[]>([]);
  readonly isLoading = signal(true);
  readonly pageError = signal<string | null>(null);
  readonly actionMessage = signal<string | null>(null);
  readonly favoriteIds = signal<Set<string>>(new Set());
  readonly favoriteAddedPopup = signal(false);
  private favoritePopupTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      if (this.authService.isAuthenticated()) {
        this.loadFavorites();
      } else {
        this.favoriteIds.set(new Set());
      }
    });
  }

  ngOnInit(): void {
    this.loadHomepageData();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  addToCart(product: ProductCard): void {
    this.cartService.addProduct(product);
    this.actionMessage.set(`${product.title} ajouté au panier.`);
  }

  getProductImage(product: ProductCard): string {
    const firstImage = product.images?.[0];
    if (firstImage && firstImage.trim().length > 0 && !firstImage.includes('picsum.photos')) {
      return firstImage;
    }
    const title = (product.title || 'Produit').slice(0, 30);
    return `https://placehold.co/600x400?text=${encodeURIComponent(title)}`;
  }

  toggleFavorite(productId: string): void {
    if (!this.authService.isAuthenticated()) {
      this.actionMessage.set(this.t('home.loginForFavorite'));
      this.router.navigate(['/login-client'], { queryParams: { redirect: '/home' } });
      return;
    }

    const favorites = new Set(this.favoriteIds());
    if (favorites.has(productId)) {
      this.favoritesService.removeFavorite(productId).subscribe({
        next: () => {
          favorites.delete(productId);
          this.favoriteIds.set(favorites);
        }
      });
      return;
    }

    this.favoritesService.addFavorite(productId).subscribe({
      next: () => {
        favorites.add(productId);
        this.favoriteIds.set(favorites);
        this.showFavoriteAddedPopup();
      }
    });
  }

  private showFavoriteAddedPopup(): void {
    if (this.favoritePopupTimer) clearTimeout(this.favoritePopupTimer);
    this.favoriteAddedPopup.set(true);
    this.favoritePopupTimer = setTimeout(() => {
      this.favoriteAddedPopup.set(false);
      this.favoritePopupTimer = null;
    }, 3000);
  }

  closeFavoritePopup(): void {
    if (this.favoritePopupTimer) {
      clearTimeout(this.favoritePopupTimer);
      this.favoritePopupTimer = null;
    }
    this.favoriteAddedPopup.set(false);
  }

  isFavorite(productId: string): boolean {
    return this.favoriteIds().has(productId);
  }

  openFc26BuyPage(event: MouseEvent): void {
    event.preventDefault();
    window.location.href = this.fc26BuyUrl;
  }

  private loadHomepageData(): void {
    this.isLoading.set(true);
    this.pageError.set(null);

    forkJoin({
      trending: this.productService.getTrending(8).pipe(catchError(() => of([]))),
      best: this.productService.getTopSellers(8).pipe(catchError(() => of([]))),
      flash: this.productService.getFlashSales(8).pipe(catchError(() => of([]))),
      mini: this.productService.search({ sort: 'price_asc', limit: 8 }).pipe(catchError(() => of([])))
    }).subscribe({
      next: ({ trending, best, flash, mini }) => {
        this.trendingProducts.set(trending);
        this.bestSellingProducts.set(best);
        this.flashSaleProducts.set(flash);
        this.miniPriceProducts.set(mini);
      },
      error: () => this.pageError.set(this.t('auth.error')),
      complete: () => this.isLoading.set(false)
    });
  }

  private loadFavorites(): void {
    this.favoritesService.listFavoriteProductIds().subscribe({
      next: (favoriteIds) => this.favoriteIds.set(favoriteIds)
    });
  }
}
