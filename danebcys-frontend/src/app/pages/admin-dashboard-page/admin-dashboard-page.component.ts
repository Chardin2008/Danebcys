import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { DashboardPendingPayment, DashboardService, DashboardTicket } from '../../services/dashboard.service';
import { OrderService } from '../../services/order.service';
import { SubscriptionRecord, SubscriptionService } from '../../services/subscription.service';

interface AdminOrder {
  id: string;
  user_email?: string;
  total_amount: number;
  status: string;
  created_at: string;
}

interface AdminReturn {
  id: string;
  orderId: string;
  userId: string;
  userEmail?: string;
  reason: string;
  refundAmount: number;
  status: string;
  relayAddress: string;
  createdAt: string;
  depositedAt?: string;
}

@Component({
  selector: 'app-admin-dashboard-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './admin-dashboard-page.component.html',
  styleUrl: './admin-dashboard-page.component.scss'
})
export class AdminDashboardPageComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly orderService = inject(OrderService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly processingSubscriptionId = signal<string | null>(null);
  readonly processingOrderId = signal<string | null>(null);
  readonly processingReturnOrderId = signal<string | null>(null);

  readonly usersTotal = signal(0);
  readonly sellersTotal = signal(0);
  readonly adminsTotal = signal(0);
  readonly pendingPayments = signal<DashboardPendingPayment[]>([]);
  readonly pendingSubscriptions = signal<SubscriptionRecord[]>([]);
  readonly tickets = signal<DashboardTicket[]>([]);
  readonly shippedOrders = signal<AdminOrder[]>([]);
  readonly pendingReturns = signal<AdminReturn[]>([]);

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      usersTotal: this.dashboardService.getUsersTotal(undefined, 'all').pipe(catchError(() => of(0))),
      sellersTotal: this.dashboardService.getUsersTotal('vendeur', 'all').pipe(catchError(() => of(0))),
      adminsTotal: this.dashboardService.getUsersTotal('admin', 'all').pipe(catchError(() => of(0))),
      payments: this.dashboardService.getPendingPayments().pipe(catchError(() => of([]))),
      subscriptions: this.subscriptionService.listPendingSubscriptions(1, 8).pipe(catchError(() => of([]))),
      tickets: this.dashboardService.getAdminTickets(1, 8).pipe(
        catchError(() => of({ tickets: [] })),
        map((r) => r.tickets)
      ),
      shippedOrders: this.orderService.getAdminOrders('shipped').pipe(
        catchError(() => of({ orders: [] })),
        map((r) => r.orders ?? [])
      ),
      returns: this.orderService.getAdminReturns().pipe(
        catchError(() => of({ returns: [] })),
        map((r) => r.returns ?? [])
      )
    }).subscribe({
      next: ({ usersTotal, sellersTotal, adminsTotal, payments, subscriptions, tickets, shippedOrders, returns }) => {
        this.usersTotal.set(usersTotal);
        this.sellersTotal.set(sellersTotal);
        this.adminsTotal.set(adminsTotal);
        this.pendingPayments.set(payments);
        this.pendingSubscriptions.set(subscriptions);
        this.tickets.set(tickets);
        this.shippedOrders.set(shippedOrders);
        this.pendingReturns.set(returns);
      },
      error: () => this.error.set('Impossible de charger les donnees admin.'),
      complete: () => this.loading.set(false)
    });
  }

  approveSubscription(subscriptionId: string): void {
    this.processingSubscriptionId.set(subscriptionId);
    this.subscriptionService.approveSubscription(subscriptionId).subscribe({
      next: () => {
        this.pendingSubscriptions.update((items) => items.filter((item) => item.id !== subscriptionId));
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || 'Echec de validation abonnement.');
      },
      complete: () => this.processingSubscriptionId.set(null)
    });
  }

  rejectSubscription(subscriptionId: string): void {
    this.processingSubscriptionId.set(subscriptionId);
    this.subscriptionService.rejectSubscription(subscriptionId).subscribe({
      next: () => {
        this.pendingSubscriptions.update((items) => items.filter((item) => item.id !== subscriptionId));
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || 'Echec du refus abonnement.');
      },
      complete: () => this.processingSubscriptionId.set(null)
    });
  }

  markDelivered(orderId: string): void {
    this.processingOrderId.set(orderId);
    this.orderService.markDelivered(orderId).subscribe({
      next: () => {
        this.shippedOrders.update((items) => items.filter((o) => o.id !== orderId));
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || 'Erreur lors du marquage livré.');
      },
      complete: () => this.processingOrderId.set(null)
    });
  }

  approveReturn(orderId: string): void {
    this.processingReturnOrderId.set(orderId);
    this.orderService.approveReturn(orderId).subscribe({
      next: () => {
        this.pendingReturns.update((items) => items.filter((r) => r.orderId !== orderId));
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || 'Erreur lors de la validation du retour.');
      },
      complete: () => this.processingReturnOrderId.set(null)
    });
  }

  rejectReturn(orderId: string): void {
    this.processingReturnOrderId.set(orderId);
    this.orderService.rejectReturn(orderId).subscribe({
      next: () => {
        this.pendingReturns.update((items) => items.filter((r) => r.orderId !== orderId));
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || 'Erreur lors du refus du retour.');
      },
      complete: () => this.processingReturnOrderId.set(null)
    });
  }
}
