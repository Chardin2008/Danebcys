import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardOrder, DashboardService } from '../../services/dashboard.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-account-payments-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './account-payments-page.component.html',
  styleUrl: './account-payments-page.component.scss'
})
export class AccountPaymentsPageComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  readonly i18n = inject(I18nService);

  readonly orders = signal<DashboardOrder[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.loadOrders();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  loadOrders(): void {
    this.loading.set(true);
    this.dashboardService.getMyOrders().subscribe({
      next: (orders) => this.orders.set(orders),
      error: () => this.error.set(this.t('auth.error')),
      complete: () => this.loading.set(false)
    });
  }

  getStatusLabel(status: string): string {
    const map: Record<string, string> = {
      pending: 'En attente',
      pending_approval: 'En attente de validation',
      paid: 'Payé',
      rejected: 'Refusé'
    };
    return map[status] ?? status;
  }
}
