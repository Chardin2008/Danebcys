import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductCard } from '../../core/models';
import { CartService } from '../../services/cart.service';
import { I18nService } from '../../services/i18n.service';
import { ProductService } from '../../services/product.service';

const SORT_OPTIONS: { value: string; labelKey: string }[] = [
  { value: 'relevance', labelKey: 'search.sort.relevance' },
  { value: 'views', labelKey: 'search.sort.bestSellers' },
  { value: 'price_asc', labelKey: 'search.sort.priceAsc' },
  { value: 'price_desc', labelKey: 'search.sort.priceDesc' },
  { value: 'date_desc', labelKey: 'search.sort.newest' },
  { value: 'date_asc', labelKey: 'search.sort.oldest' }
];

@Component({
  selector: 'app-search-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './search-page.component.html',
  styleUrl: './search-page.component.scss'
})
export class SearchPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly productService = inject(ProductService);
  private readonly cartService = inject(CartService);
  private readonly titleService = inject(Title);
  readonly i18n = inject(I18nService);

  readonly products = signal<ProductCard[]>([]);
  readonly loading = signal(true);
  readonly sortOptions = SORT_OPTIONS;
  currentSort = signal('');
  readonly isFlashMode = signal(false);

  private updatePageTitle(params: Record<string, string>): void {
    const tag = params['tag'] ?? '';
    const sort = params['sort'] ?? '';
    const flash = params['flash'] ?? '';
    const sellerId = params['sellerId'] ?? '';
    if (flash === 'true') {
      this.titleService.setTitle('Ventes flash | DANEBCYS');
    } else if (sellerId) {
      this.titleService.setTitle('Boutique vendeur | DANEBCYS');
    } else if (tag === 'local') {
      this.titleService.setTitle('Artisanat local | DANEBCYS');
    } else if (tag === 'vintage') {
      this.titleService.setTitle('Mode Vintage | DANEBCYS');
    } else if (tag === 'refurbished') {
      this.titleService.setTitle('Reconditionné | DANEBCYS');
    } else if (sort === 'views') {
      this.titleService.setTitle('Les meilleures ventes | DANEBCYS');
    } else if (sort === 'date_desc') {
      this.titleService.setTitle('Dernières tendances | DANEBCYS');
    } else if (sort === 'price_asc') {
      this.titleService.setTitle('Petits prix | DANEBCYS');
    } else {
      this.titleService.setTitle('Recherche | DANEBCYS');
    }
  }

  ngOnInit(): void {
    this.route.queryParams.subscribe((params) => {
      const q = params['q'] ?? '';
      const categoryId = params['categoryId'] ?? '';
      const tag = params['tag'] ?? '';
      const sort = params['sort'] ?? '';
      const flash = params['flash'] ?? '';
      const sellerId = params['sellerId'] ?? '';
      this.isFlashMode.set(flash === 'true');
      this.currentSort.set(sort || 'relevance');
      this.updatePageTitle({ tag, sort, flash, sellerId });

      this.loading.set(true);
      if (flash === 'true') {
        this.productService.getFlashSales(24).subscribe({
          next: (products) => this.products.set(products),
          complete: () => this.loading.set(false)
        });
      } else {
        const sellerId = params['sellerId'] ?? '';
        const requestParams: Record<string, string | number> = { limit: 24 };
        if (q) requestParams['q'] = q;
        if (categoryId) requestParams['categoryId'] = categoryId;
        if (tag) requestParams['tag'] = tag;
        if (sort) requestParams['sort'] = sort;
        if (sellerId) requestParams['sellerId'] = sellerId;
        this.productService.search(requestParams).subscribe({
          next: (products) => this.products.set(products),
          complete: () => this.loading.set(false)
        });
      }
    });
  }

  onSortChange(sortValue: string): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { ...this.route.snapshot.queryParams, sort: sortValue || undefined },
      queryParamsHandling: 'merge'
    });
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  addToCart(product: ProductCard): void {
    this.cartService.addProduct(product);
  }
}
