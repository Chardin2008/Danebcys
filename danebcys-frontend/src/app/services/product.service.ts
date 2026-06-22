import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';
import { CatalogCategoryNode, ProductCard, ProductSuggestion, SearchResponse } from '../core/models';

@Injectable({
  providedIn: 'root'
})
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = API_BASE_URL;

  getTrending(limit = 4): Observable<ProductCard[]> {
    return this.http
      .get<{ trending: ProductCard[] }>(`${this.apiBase}/search/trending`, {
        params: new HttpParams().set('limit', String(limit))
      })
      .pipe(map((response) => response.trending ?? []));
  }

  getTopSellers(limit = 8): Observable<ProductCard[]> {
    return this.http
      .get<{ products: unknown[] }>(`${this.apiBase}/products/top-sellers`, {
        params: new HttpParams().set('limit', String(limit))
      })
      .pipe(map((response) => (response.products ?? []).map((item) => this.normalizeProduct(item))));
  }

  getFlashSales(limit = 8): Observable<ProductCard[]> {
    return this.http
      .get<{ products: unknown[] }>(`${this.apiBase}/products/flash-sales`, {
        params: new HttpParams().set('limit', String(limit))
      })
      .pipe(map((response) => (response.products ?? []).map((item) => this.normalizeProduct(item))));
  }

  /** Annonces publiques d'un vendeur (source PostgreSQL, cohérent avec le dashboard vendeur). */
  getSellerCatalog(
    sellerId: string,
    page = 1,
    limit = 48
  ): Observable<{ products: ProductCard[]; pagination: { page: number; limit: number; total: number; pages: number } }> {
    const params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    return this.http
      .get<{
        products?: unknown[];
        pagination?: { page: number; limit: number; total: number; pages: number };
      }>(`${this.apiBase}/products/seller/${encodeURIComponent(sellerId)}`, { params })
      .pipe(
        map((response) => ({
          products: (response.products ?? []).map((item) => this.normalizeProduct(item)),
          pagination: response.pagination ?? {
            page,
            limit,
            total: (response.products ?? []).length,
            pages: 1
          }
        }))
      );
  }

  search(params: Record<string, string | number>): Observable<ProductCard[]> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      httpParams = httpParams.set(key, String(value));
    }
    return this.http
      .get<SearchResponse>(`${this.apiBase}/search`, { params: httpParams })
      .pipe(map((response) => response.results ?? []));
  }

  getCategories(): Observable<CatalogCategoryNode[]> {
    return this.http
      .get<{ categories: CatalogCategoryNode[] }>(`${this.apiBase}/products/categories`)
      .pipe(map((response) => response.categories ?? []));
  }

  createCategory(name: string, parentId?: string | null): Observable<{ category: { id: string; name: string; parentId?: string | null } }> {
    return this.http.post<{ category: { id: string; name: string; parentId?: string | null } }>(
      `${this.apiBase}/products/admin/categories`,
      { name, parentId: parentId || undefined }
    );
  }

  deleteCategory(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiBase}/products/admin/categories/${id}`);
  }

  getSuggestions(query: string, limit = 8): Observable<ProductSuggestion[]> {
    return this.http
      .get<{ suggestions: ProductSuggestion[] }>(`${this.apiBase}/search/suggestions`, {
        params: new HttpParams().set('q', query).set('limit', String(limit))
      })
      .pipe(map((response) => response.suggestions ?? []));
  }

  getProduct(id: string): Observable<ProductCard | null> {
    return this.http
      .get<{ product: ProductCard }>(`${this.apiBase}/search/product/${id}`)
      .pipe(map((response) => response.product ?? null));
  }

  getProductReviews(productId: string, page = 1, limit = 10): Observable<{ reviews: Array<{ id: string; rating: number; comment?: string; userName?: string; createdAt: string }>; pagination: { total: number } }> {
    const params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    return this.http.get<{ reviews: Array<{ id: string; rating: number; comment?: string; userName?: string; createdAt: string }>; pagination: { total: number; page: number; limit: number; pages: number } }>(`${this.apiBase}/products/${productId}/reviews`, { params }).pipe(
      map((r) => ({ reviews: r.reviews ?? [], pagination: { total: r.pagination?.total ?? 0 } }))
    );
  }

  getReviewEligibility(productId: string): Observable<{ eligible: boolean; reason?: string }> {
    return this.http.get<{ eligible: boolean; reason?: string }>(`${this.apiBase}/products/${productId}/reviews/eligibility`);
  }

  addReview(productId: string, rating: number, comment?: string): Observable<{ review: unknown }> {
    return this.http.post<{ review: unknown }>(`${this.apiBase}/products/${productId}/reviews`, { rating, comment });
  }

  getMyAds(limit = 50): Observable<ProductCard[]> {
    return this.http
      .get<{ products: unknown[] }>(`${this.apiBase}/products/me`, {
        params: new HttpParams().set('limit', String(limit))
      })
      .pipe(map((response) => (response.products ?? []).map((item) => this.normalizeProduct(item))));
  }

  enableFlashSale(productId: string, discountPercent: number, durationHours = 24): Observable<ProductCard> {
    return this.http
      .put<{ product: unknown }>(`${this.apiBase}/products/${productId}/flash-sale`, { discountPercent, durationHours })
      .pipe(map((response) => this.normalizeProduct(response.product)));
  }

  disableFlashSale(productId: string): Observable<ProductCard> {
    return this.http
      .delete<{ product: unknown }>(`${this.apiBase}/products/${productId}/flash-sale`)
      .pipe(map((response) => this.normalizeProduct(response.product)));
  }

  createProduct(payload: {
    title: string;
    description?: string;
    price: number;
    stock: number;
    categoryId?: string;
    city?: string;
    country?: string;
    images?: string[];
  }): Observable<ProductCard> {
    return this.http
      .post<{ product: unknown }>(`${this.apiBase}/products`, payload)
      .pipe(map((response) => this.normalizeProduct(response.product)));
  }

  updateProduct(
    productId: string,
    payload: Partial<{
      title: string;
      description: string;
      price: number;
      stock: number;
      categoryId: string;
      city: string;
      country: string;
      images: string[];
    }>
  ): Observable<ProductCard> {
    return this.http
      .put<{ product: unknown }>(`${this.apiBase}/products/${productId}`, payload)
      .pipe(map((response) => this.normalizeProduct(response.product)));
  }

  deleteProduct(productId: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiBase}/products/${productId}`);
  }

  private normalizeProduct(raw: unknown): ProductCard {
    const item = (raw ?? {}) as Record<string, unknown>;
    return {
      productId: String(item['productId'] ?? item['id'] ?? ''),
      title: String(item['title'] ?? ''),
      description: String(item['description'] ?? ''),
      price: Number(item['price'] ?? 0),
      basePrice: item['basePrice'] === undefined || item['basePrice'] === null ? undefined : Number(item['basePrice']),
      stock: Number(item['stock'] ?? 0),
      city: String(item['city'] ?? ''),
      country: String(item['country'] ?? ''),
      categoryId: String(item['categoryId'] ?? ''),
      categoryName: String(item['categoryName'] ?? ''),
      images: Array.isArray(item['images']) ? item['images'].map((image) => String(image)) : [],
      viewsCount: Number(item['viewsCount'] ?? 0),
      reviewsCount: item['reviewsCount'] === undefined || item['reviewsCount'] === null ? undefined : Number(item['reviewsCount']),
      isFlashSale: Boolean(item['isFlashSale']),
      flashSaleDiscountPercent:
        item['flashSaleDiscountPercent'] === undefined || item['flashSaleDiscountPercent'] === null
          ? null
          : Number(item['flashSaleDiscountPercent']),
      flashSalePrice:
        item['flashSalePrice'] === undefined || item['flashSalePrice'] === null
          ? null
          : Number(item['flashSalePrice']),
      flashSaleStartedAt: item['flashSaleStartedAt'] ? String(item['flashSaleStartedAt']) : null,
      quantitySold: item['quantitySold'] === undefined || item['quantitySold'] === null ? undefined : Number(item['quantitySold']),
      sellerId: item['sellerId'] ? String(item['sellerId']) : undefined,
      sellerName: item['sellerName'] ? String(item['sellerName']) : undefined
    };
  }
}
