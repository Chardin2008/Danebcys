import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../services/i18n.service';
import { OrderService } from '../../services/order.service';

interface OrderItem {
  id: string;
  status: string;
  payment_status?: string;
  total_amount: number;
  created_at: string;
  return_status?: string | null;
}

@Component({
  selector: 'app-orders-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './orders-page.component.html',
  styleUrl: './orders-page.component.scss'
})
export class OrdersPageComponent implements OnInit {
  private readonly orderService = inject(OrderService);
  readonly i18n = inject(I18nService);

  readonly orders = signal<OrderItem[]>([]);
  readonly loading = signal(true);
  readonly returnModalOrder = signal<OrderItem | null>(null);
  readonly returnReason = signal('');
  readonly returnPostalCode = signal('');
  readonly returnSubmitting = signal(false);
  readonly returnError = signal<string | null>(null);
  readonly returnSuccess = signal<{ refundAmount: number; relayAddress: string } | null>(null);

  ngOnInit(): void {
    this.orderService.listOrders().subscribe({
      next: (response) => this.orders.set(response.orders ?? []),
      complete: () => this.loading.set(false)
    });
  }

  listOrders(): void {
    this.orderService.listOrders().subscribe({
      next: (response) => this.orders.set(response.orders ?? [])
    });
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  statusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending: 'En attente',
      pending_approval: 'En attente',
      in_preparation: 'En préparation',
      shipped: 'Envoyé',
      delivered: 'Livré',
      paid: 'Payé',
      rejected: 'Refusé',
      cancelled: 'Annulé',
      returned: 'Retourné'
    };
    return labels[status] ?? status;
  }

  canViewInvoice(order: OrderItem): boolean {
    return order.payment_status === 'paid';
  }

  canRequestReturn(order: OrderItem): boolean {
    return order.status === 'delivered' && !order.return_status;
  }

  canMarkDeposited(order: OrderItem): boolean {
    return order.return_status === 'return_pending_deposit';
  }

  openReturnModal(order: OrderItem): void {
    this.returnModalOrder.set(order);
    this.returnReason.set('');
    this.returnPostalCode.set('');
    this.returnError.set(null);
    this.returnSuccess.set(null);
  }

  closeReturnModal(): void {
    this.returnModalOrder.set(null);
    this.returnError.set(null);
    this.returnSuccess.set(null);
  }

  submitReturn(): void {
    const order = this.returnModalOrder();
    if (!order || !this.returnReason().trim()) return;
    this.returnSubmitting.set(true);
    this.returnError.set(null);
    const body: { reason: string; postalCode?: string } = { reason: this.returnReason().trim() };
    const pc = this.returnPostalCode().trim();
    if (pc) body.postalCode = pc;
    this.orderService.requestReturn(order.id, body).subscribe({
      next: (res) => {
        this.returnSuccess.set({ refundAmount: res.refundAmount, relayAddress: res.relayAddress });
        this.returnSubmitting.set(false);
        this.listOrders();
        setTimeout(() => this.closeReturnModal(), 4000);
      },
      error: (err) => {
        this.returnError.set(err?.error?.error ?? 'Erreur lors de la demande de retour');
        this.returnSubmitting.set(false);
      }
    });
  }

  markDeposited(order: OrderItem): void {
    this.orderService.markReturnDeposited(order.id).subscribe({
      next: () => this.listOrders(),
      error: () => {}
    });
  }

  returnStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      return_pending_deposit: 'En attente de dépôt',
      return_deposited: 'En attente de validation admin',
      return_approved: 'Remboursé (versement sous 15 jours)',
      return_rejected: 'Retour refusé'
    };
    return labels[status] ?? status;
  }
}
