import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { I18nService } from '../../services/i18n.service';
import { OrderService, PendingPayment } from '../../services/order.service';

@Component({
  selector: 'app-admin-payments-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-payments-page.component.html',
  styleUrl: './admin-payments-page.component.scss'
})
export class AdminPaymentsPageComponent implements OnInit {
  private readonly orderService = inject(OrderService);
  readonly i18n = inject(I18nService);

  t(key: string): string {
    return this.i18n.t(key);
  }

  readonly payments = signal<PendingPayment[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly processing = signal<string | null>(null);

  ngOnInit(): void {
    this.loadPayments();
  }

  loadPayments(): void {
    this.loading.set(true);
    this.error.set(null);
    this.orderService.getPendingPayments().subscribe({
      next: (res: { payments: PendingPayment[] }) => this.payments.set(res.payments ?? []),
      error: (err: { error?: { error?: string }; message?: string }) => this.error.set(err.error?.error || err.message || 'Erreur'),
      complete: () => this.loading.set(false)
    });
  }

  approve(orderId: string): void {
    this.processing.set(orderId);
    this.orderService.approvePayment(orderId).subscribe({
      next: () => {
        this.payments.update((list) => list.filter((p) => p.orderId !== orderId));
        this.processing.set(null);
      },
      error: (err: { error?: { error?: string }; message?: string }) => {
        this.error.set(err.error?.error || err.message || 'Erreur');
        this.processing.set(null);
      }
    });
  }

  reject(orderId: string): void {
    this.processing.set(orderId);
    this.orderService.rejectPayment(orderId).subscribe({
      next: () => {
        this.payments.update((list) => list.filter((p) => p.orderId !== orderId));
        this.processing.set(null);
      },
      error: (err: { error?: { error?: string }; message?: string }) => {
        this.error.set(err.error?.error || err.message || 'Erreur');
        this.processing.set(null);
      }
    });
  }
}
