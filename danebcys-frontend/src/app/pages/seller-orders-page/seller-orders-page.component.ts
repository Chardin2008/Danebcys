import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrderService, SellerOrder, SellerOrderItem } from '../../services/order.service';

@Component({
  selector: 'app-seller-orders-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './seller-orders-page.component.html',
  styleUrl: './seller-orders-page.component.scss'
})
export class SellerOrdersPageComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly orderService = inject(OrderService);
  private readonly router = inject(Router);

  readonly orders = signal<SellerOrder[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly pagination = signal<{ page: number; limit: number; total: number; pages: number } | null>(null);
  readonly preparedItems = signal<Set<string>>(new Set());
  readonly completingOrderId = signal<string | null>(null);

  ngOnInit(): void {
    if (!this.ensureAccess()) return;
    this.loadOrders();
  }

  private ensureAccess(): boolean {
    if (!this.authService.isAuthenticated()) {
      this.router.navigate(['/login-vendeur'], { queryParams: { redirect: '/seller/orders' } });
      return false;
    }
    if (!this.authService.user()?.emailVerified) {
      this.router.navigate(['/verify-email'], { queryParams: { redirect: '/seller/orders', flow: 'seller' } });
      return false;
    }
    if (this.authService.user()?.role !== 'vendeur') {
      this.router.navigate(['/seller/subscription']);
      return false;
    }
    return true;
  }

  private loadOrders(): void {
    this.loading.set(true);
    this.error.set(null);
    this.orderService.listSellerOrders().subscribe({
      next: (res) => {
        this.orders.set(res.orders ?? []);
        this.pagination.set(res.pagination ?? null);
      },
      error: (err: { error?: { error?: string } }) =>
        this.error.set(err.error?.error || 'Erreur chargement des commandes'),
      complete: () => this.loading.set(false)
    });
  }

  statusClass(status: string | undefined): string {
    if (!status) return '';
    const map: Record<string, string> = {
      pending: 'status-pending',
      in_preparation: 'status-pending',
      paid: 'status-paid',
      shipped: 'status-shipped',
      delivered: 'status-delivered',
      cancelled: 'status-cancelled',
      returned: 'status-cancelled',
      pending_approval: 'status-pending_approval',
      rejected: 'status-cancelled'
    };
    return map[status] ?? '';
  }

  statusLabel(status: string | undefined): string {
    if (!status) return '-';
    const labels: Record<string, string> = {
      pending: 'En attente',
      in_preparation: 'En préparation',
      paid: 'Payée',
      shipped: 'Expédiée',
      delivered: 'Livrée',
      cancelled: 'Annulée',
      returned: 'Retournée',
      pending_approval: 'Paiement en attente'
    };
    return labels[status] ?? status;
  }

  itemKey(orderId: string, productId: string): string {
    return `${orderId}-${productId}`;
  }

  isPrepared(orderId: string, productId: string): boolean {
    return this.preparedItems().has(this.itemKey(orderId, productId));
  }

  togglePrepared(orderId: string, productId: string): void {
    const key = this.itemKey(orderId, productId);
    this.preparedItems.update((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  allItemsPrepared(order: SellerOrder): boolean {
    if (!order.items?.length) return false;
    return order.items.every((item) => this.preparedItems().has(this.itemKey(order.id, item.product_id)));
  }

  canCompleteOrder(order: SellerOrder): boolean {
    const status = order.status ?? order.payment_status;
    return status === 'in_preparation' && this.allItemsPrepared(order);
  }

  completeOrder(order: SellerOrder): void {
    if (!this.canCompleteOrder(order)) return;
    this.completingOrderId.set(order.id);
    this.error.set(null);
    this.orderService.completeSellerOrder(order.id).subscribe({
      next: () => {
        this.preparedItems.update((set) => {
          const next = new Set(set);
          order.items?.forEach((item) => next.delete(this.itemKey(order.id, item.product_id)));
          return next;
        });
        this.loadOrders();
      },
      error: (err: { error?: { error?: string } }) =>
        this.error.set(err.error?.error || 'Erreur'),
      complete: () => this.completingOrderId.set(null)
    });
  }

  lineTotal(item: SellerOrderItem): number {
    const price = item.price_at_add ?? item.price_at_purchase;
    const p = typeof price === 'string' ? parseFloat(price) : (price ?? 0);
    return (Number.isFinite(p) ? p : 0) * (item.quantity || 0);
  }

  formatDate(dateStr: string | undefined): string {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('fr-FR', { dateStyle: 'medium' });
  }
}
