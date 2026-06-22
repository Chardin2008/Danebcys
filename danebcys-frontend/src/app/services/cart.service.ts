import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Observable, map, switchMap, tap } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';
import { ProductCard } from '../core/models';
import { AuthService } from './auth.service';

interface CartApiItem {
  id: string;
  product_id: string;
  product_title: string;
  price_at_add: number;
  quantity: number;
  stock?: number | null;
}

interface CartApiResponse {
  items: CartApiItem[];
  total: number;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  price: number;
  quantity: number;
  image: string;
  stock?: number | null;
}

@Injectable({
  providedIn: 'root'
})
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiBase = API_BASE_URL;
  private readonly storageKey = 'danebcys-guest-cart';

  readonly items = signal<CartItem[]>([]);
  readonly total = computed(() =>
    this.items().reduce((sum, item) => sum + item.price * item.quantity, 0)
  );
  readonly count = computed(() =>
    this.items().reduce((sum, item) => sum + item.quantity, 0)
  );

  constructor() {
    effect(() => {
      if (this.authService.isAuthenticated()) {
        this.syncGuestCartToServer().subscribe({
          error: () => this.loadServerCart().subscribe()
        });
      } else {
        this.items.set(this.readGuestItems());
      }
    });
  }

  addProduct(product: ProductCard): void {
    if (this.authService.isAuthenticated()) {
      this.http
        .post(`${this.apiBase}/cart/add`, {
          productId: product.productId,
          quantity: 1
        })
        .pipe(switchMap(() => this.loadServerCart()))
        .subscribe();
      return;
    }

    const items = this.readGuestItems();
    const existing = items.find((item) => item.productId === product.productId);
    if (existing) {
      existing.quantity += 1;
    } else {
      items.push({
        id: `guest-${product.productId}`,
        productId: product.productId,
        name: product.title,
        price: product.price,
        quantity: 1,
        image: product.images?.[0] ?? ''
      });
    }
    this.persistGuest(items);
  }

  updateQuantity(item: CartItem, quantity: number): void {
    if (quantity < 1) return;

    if (this.authService.isAuthenticated()) {
      this.http
        .put(`${this.apiBase}/cart/${item.id}`, { quantity })
        .pipe(switchMap(() => this.loadServerCart()))
        .subscribe();
      return;
    }

    const items = this.readGuestItems().map((cartItem) =>
      cartItem.id === item.id ? { ...cartItem, quantity } : cartItem
    );
    this.persistGuest(items);
  }

  removeItem(item: CartItem): void {
    if (this.authService.isAuthenticated()) {
      this.http
        .delete(`${this.apiBase}/cart/${item.id}`)
        .pipe(switchMap(() => this.loadServerCart()))
        .subscribe();
      return;
    }

    const items = this.readGuestItems().filter((cartItem) => cartItem.id !== item.id);
    this.persistGuest(items);
  }

  createOrder(): Observable<{ orderId: string }> {
    return this.http
      .post<{ order: { id: string } }>(`${this.apiBase}/orders`, {
        paymentMethod: 'card'
      })
      .pipe(
        map((response) => ({ orderId: response.order.id })),
        tap(() => this.items.set([]))
      );
  }

  checkout(): Observable<{ orderId: string }> {
    return this.createOrder();
  }

  loadServerCart(): Observable<CartItem[]> {
    return this.http.get<CartApiResponse>(`${this.apiBase}/cart`).pipe(
      map((response) => response.items.map((item) => this.fromApiItem(item))),
      tap((items) => {
        this.items.set(items);
      })
    );
  }

  private syncGuestCartToServer(): Observable<CartItem[]> {
    const guestItems = this.readGuestItems();
    if (guestItems.length === 0) {
      return this.loadServerCart();
    }

    return this.http
      .post(`${this.apiBase}/cart/add`, {
        productId: guestItems[0].productId,
        quantity: guestItems[0].quantity
      })
      .pipe(
        switchMap(() => {
          const remaining = guestItems.slice(1);
          if (remaining.length === 0) {
            this.persistGuest([]);
            return this.loadServerCart();
          }

          let chain: Observable<unknown> = this.http.post(`${this.apiBase}/cart/add`, {
            productId: remaining[0].productId,
            quantity: remaining[0].quantity
          });

          for (const item of remaining.slice(1)) {
            chain = chain.pipe(
              switchMap(() =>
                this.http.post(`${this.apiBase}/cart/add`, {
                  productId: item.productId,
                  quantity: item.quantity
                })
              )
            );
          }

          return chain.pipe(
            switchMap(() => {
              this.persistGuest([]);
              return this.loadServerCart();
            })
          );
        })
      );
  }

  private fromApiItem(item: CartApiItem): CartItem {
    return {
      id: item.id,
      productId: item.product_id,
      name: item.product_title,
      price: Number(item.price_at_add),
      quantity: item.quantity,
      image: '',
      stock: item.stock
    };
  }

  private readGuestItems(): CartItem[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
    } catch {
      return [];
    }
  }

  private persistGuest(items: CartItem[]): void {
    if (typeof window === 'undefined') return;
    this.items.set(items);
    window.localStorage.setItem(this.storageKey, JSON.stringify(items));
  }
}
