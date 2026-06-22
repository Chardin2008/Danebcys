import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ProductCard } from '../../core/models';
import { FavoritesService } from '../../services/favorites.service';
import { I18nService } from '../../services/i18n.service';
import { ProductService } from '../../services/product.service';

@Component({
  selector: 'app-account-favorites-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './account-favorites-page.component.html',
  styleUrl: './account-favorites-page.component.scss'
})
export class AccountFavoritesPageComponent implements OnInit {
  private readonly favoritesService = inject(FavoritesService);
  private readonly productService = inject(ProductService);
  readonly i18n = inject(I18nService);

  readonly products = signal<ProductCard[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.loadFavorites();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  getProductImage(p: ProductCard): string {
    const img = p.images?.[0];
    return img && img.trim() ? img : 'https://placehold.co/600x400?text=Produit';
  }

  removeFavorite(productId: string): void {
    this.favoritesService.removeFavorite(productId).subscribe({
      next: () => this.loadFavorites(),
      error: () => this.error.set(this.t('auth.error'))
    });
  }

  private loadFavorites(): void {
    this.loading.set(true);
    this.error.set(null);
    this.favoritesService.listFavoriteProductIds().subscribe({
      next: (ids) => {
        const productIds = Array.from(ids);
        if (productIds.length === 0) {
          this.products.set([]);
          this.loading.set(false);
          return;
        }
        forkJoin(
          productIds.map((id) =>
            this.productService.getProduct(id).pipe(
              catchError(() => of(null))
            )
          )
        ).subscribe({
          next: (results) => {
            this.products.set(results.filter((p): p is ProductCard => p != null));
          },
          complete: () => this.loading.set(false)
        });
      },
      error: () => {
        this.error.set(this.t('auth.error'));
        this.loading.set(false);
      }
    });
  }
}
