import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '../../services/i18n.service';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-order-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './order-detail-page.component.html',
  styleUrl: './order-detail-page.component.scss'
})
export class OrderDetailPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly orderService = inject(OrderService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly order = signal<{
    id: string;
    status: string;
    payment_status?: string;
    total_amount: number;
    created_at: string;
    return_status?: string | null;
    items: Array<{ productId: string; title: string; quantity: number; price: number; subtotal: number }>;
  } | null>(null);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('Commande introuvable');
      this.loading.set(false);
      return;
    }
    this.orderService.getOrder(id).subscribe({
      next: (o) => this.order.set(o),
      error: (err) => {
        this.error.set(err.error?.error || 'Commande introuvable');
        this.loading.set(false);
      },
      complete: () => this.loading.set(false)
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

  returnStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      return_pending_deposit: 'En attente de dépôt',
      return_deposited: 'En attente de validation admin',
      return_approved: 'Remboursé (versement sous 15 jours)',
      return_rejected: 'Retour refusé'
    };
    return labels[status] ?? status;
  }

  canViewInvoice(): boolean {
    const o = this.order();
    return !!o && o.payment_status === 'paid';
  }

  isDelivered(): boolean {
    return this.order()?.status === 'delivered';
  }
}
