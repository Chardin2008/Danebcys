import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { DashboardOrder, DashboardService } from '../../services/dashboard.service';
import { I18nService } from '../../services/i18n.service';
import { OrderService } from '../../services/order.service';
import { ProductService } from '../../services/product.service';
import { SubscriptionService } from '../../services/subscription.service';

interface AccountCard {
  titleKey: string;
  subtitleKey: string;
  icon: string;
  route: string;
}

@Component({
  selector: 'app-account-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './account-page.component.html',
  styleUrl: './account-page.component.scss'
})
export class AccountPageComponent implements OnInit, OnDestroy {
  readonly authService = inject(AuthService);
  readonly i18n = inject(I18nService);
  private readonly dashboardService = inject(DashboardService);
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly productService = inject(ProductService);
  private readonly orderService = inject(OrderService);

  readonly loading = signal(true);
  readonly ordersCount = signal(0);
  readonly favoritesCount = signal(0);
  readonly unreadNotifications = signal(0);
  readonly unreadMessages = signal(0);
  readonly premiumStatus = signal<'none' | 'pending' | 'active' | 'rejected' | 'expired'>('none');
  /** Libellé du plan actif (ex. « Premium », « Premium avancé ») — affiché à la place du statut brut si actif. */
  readonly premiumPlanLabel = signal<string | null>(null);
  readonly recentOrders = signal<DashboardOrder[]>([]);
  readonly pendingPaymentsCount = signal(0);
  readonly usersTotalCount = signal(0);
  readonly ticketsCount = signal(0);
  /** Affiche une popup "Vous avez X nouveaux messages" pendant 4 s (client/vendeur uniquement). */
  readonly newMessagesPopupCount = signal<number | null>(null);
  private popupTimeoutId: ReturnType<typeof setTimeout> | null = null;

  readonly isAdmin = computed(() => this.authService.user()?.role === 'admin');
  readonly isAssistance = computed(() => this.authService.user()?.role === 'assistance');
  readonly isClient = computed(() => this.authService.user()?.role === 'user');
  readonly isSeller = computed(() => this.authService.user()?.role === 'vendeur');
  readonly isClientOrSeller = computed(() => {
    const r = this.authService.user()?.role;
    return r === 'user' || r === 'vendeur';
  });

  readonly sellerProductsCount = signal(0);
  readonly sellerOrdersPendingCount = signal(0);
  readonly sellerPlanLabel = signal<string | null>(null);
  readonly sellerTotalStock = signal(0);
  readonly sellerRecentOrders = signal<DashboardOrder[]>([]);

  ngOnInit(): void {
    this.loadDashboardData();
  }

  ngOnDestroy(): void {
    if (this.popupTimeoutId != null) {
      clearTimeout(this.popupTimeoutId);
    }
  }

  readonly cards = computed<AccountCard[]>(() => {
    const role = this.authService.user()?.role;

    if (role === 'admin') {
      return [
        { titleKey: 'account.cards.adminDashboard.title', subtitleKey: 'account.cards.adminDashboard.subtitle', icon: 'fas fa-tachometer-alt', route: '/admin/dashboard' },
        { titleKey: 'account.cards.adminUsers.title', subtitleKey: 'account.cards.adminUsers.subtitle', icon: 'fas fa-users', route: '/admin/users' },
        { titleKey: 'account.cards.adminPayments.title', subtitleKey: 'account.cards.adminPayments.subtitle', icon: 'fas fa-credit-card', route: '/admin/payments' },
        { titleKey: 'account.cards.messaging.title', subtitleKey: 'account.cards.messaging.subtitle', icon: 'fas fa-envelope', route: '/account/messaging' }
      ];
    }

    if (role === 'assistance') {
      return [
        { titleKey: 'account.cards.assistanceDashboard.title', subtitleKey: 'account.cards.assistanceDashboard.subtitle', icon: 'fas fa-headset', route: '/assistance/dashboard' },
        { titleKey: 'account.cards.adminUsers.title', subtitleKey: 'account.cards.assistanceUsers.subtitle', icon: 'fas fa-users', route: '/admin/users' },
        { titleKey: 'account.cards.security.title', subtitleKey: 'account.cards.security.subtitle', icon: 'fas fa-shield-alt', route: '/account/security' },
        { titleKey: 'account.cards.support.title', subtitleKey: 'account.cards.support.subtitle', icon: 'fas fa-life-ring', route: '/contact' }
      ];
    }

    if (role === 'vendeur') {
      return [
        { titleKey: 'account.cards.sellerStock.title', subtitleKey: 'account.cards.sellerStock.subtitle', icon: 'fas fa-boxes-stacked', route: '/seller/ads' },
        { titleKey: 'account.cards.sellerAds.title', subtitleKey: 'account.cards.sellerAds.subtitle', icon: 'fas fa-tag', route: '/seller/ads' },
        { titleKey: 'account.cards.flashSales.title', subtitleKey: 'account.cards.flashSales.subtitle', icon: 'fas fa-bolt', route: '/seller/flash-sales' },
        { titleKey: 'account.cards.sellerOrders.title', subtitleKey: 'account.cards.sellerOrders.subtitle', icon: 'fas fa-box-open', route: '/seller/orders' },
        { titleKey: 'account.cards.security.title', subtitleKey: 'account.cards.security.subtitle', icon: 'fas fa-shield-alt', route: '/account/security' },
        { titleKey: 'account.cards.sellerSubscription.title', subtitleKey: 'account.cards.sellerSubscription.subtitle', icon: 'fas fa-crown', route: '/seller/subscription' },
        { titleKey: 'account.cards.messaging.title', subtitleKey: 'account.cards.sellerMessaging.subtitle', icon: 'fas fa-envelope', route: '/account/messaging' },
        { titleKey: 'account.cards.notifications.title', subtitleKey: 'account.cards.notifications.subtitle', icon: 'fas fa-bell', route: '/account/notifications' },
        { titleKey: 'account.cards.support.title', subtitleKey: 'account.cards.support.subtitle', icon: 'fas fa-headset', route: '/contact' },
        { titleKey: 'account.cards.seller.title', subtitleKey: 'account.cards.seller.subtitle', icon: 'fas fa-store', route: '/seller/dashboard' }
      ];
    }

    return [
      { titleKey: 'account.cards.orders.title', subtitleKey: 'account.cards.orders.subtitle', icon: 'fas fa-box-open', route: '/orders' },
      { titleKey: 'account.cards.favorites.title', subtitleKey: 'account.cards.favorites.subtitle', icon: 'fas fa-heart', route: '/account/favorites' },
      { titleKey: 'account.cards.security.title', subtitleKey: 'account.cards.security.subtitle', icon: 'fas fa-shield-alt', route: '/account/security' },
      { titleKey: 'account.cards.payments.title', subtitleKey: 'account.cards.payments.subtitle', icon: 'fas fa-credit-card', route: '/account/payments' },
      { titleKey: 'account.cards.addresses.title', subtitleKey: 'account.cards.addresses.subtitle', icon: 'fas fa-map-marker-alt', route: '/account/addresses' },
      { titleKey: 'account.cards.subscription.title', subtitleKey: 'account.cards.subscription.subtitle', icon: 'fas fa-crown', route: '/account/subscription' },
      { titleKey: 'account.cards.notifications.title', subtitleKey: 'account.cards.notifications.subtitle', icon: 'fas fa-bell', route: '/account/notifications' },
      { titleKey: 'account.cards.messaging.title', subtitleKey: 'account.cards.messaging.subtitle', icon: 'fas fa-envelope', route: '/account/messaging' },
      { titleKey: 'account.cards.reviews.title', subtitleKey: 'account.cards.reviews.subtitle', icon: 'fas fa-star', route: '/account/reviews' },
      { titleKey: 'account.cards.support.title', subtitleKey: 'account.cards.support.subtitle', icon: 'fas fa-headset', route: '/contact' }
    ];
  });

  t(key: string): string {
    return this.i18n.t(key);
  }

  getNewMessagesPopupText(): string {
    const count = this.newMessagesPopupCount();
    return count != null ? this.t('account.newMessagesPopup').replace('{count}', String(count)) : '';
  }

  /** Libellé du statut premium (NONE, PENDING, etc.) — utilisé quand pas de plan actif. */
  premiumStatusLabel(): string {
    const status = this.premiumStatus();
    const labels: Record<string, string> = {
      none: this.t('account.premium.none'),
      pending: this.t('account.premium.pending'),
      active: this.t('account.premium.active'),
      rejected: this.t('account.premium.rejected'),
      expired: this.t('account.premium.expired')
    };
    return labels[status] ?? status;
  }

  private loadDashboardData(): void {
    this.loading.set(true);
    const role = this.authService.user()?.role;

    if (role === 'admin') {
      forkJoin({
        payments: this.dashboardService.getPendingPayments().pipe(catchError(() => of([]))),
        users: this.dashboardService.getUsersTotal().pipe(catchError(() => of(0)))
      }).subscribe({
        next: ({ payments, users }) => {
          this.pendingPaymentsCount.set(payments.length);
          this.usersTotalCount.set(users);
        },
        complete: () => this.loading.set(false)
      });
      return;
    }

    if (role === 'assistance') {
      this.dashboardService.getAdminTickets(1, 100).pipe(catchError(() => of({ tickets: [], pagination: { total: 0 } }))).subscribe({
        next: (r) => this.ticketsCount.set(r.pagination?.total ?? r.tickets?.length ?? 0),
        complete: () => this.loading.set(false)
      });
      return;
    }

    if (role === 'vendeur') {
      forkJoin({
        products: this.productService.getMyAds().pipe(catchError(() => of([]))),
        ordersPending: this.orderService.listSellerOrders({ status: 'in_preparation' }).pipe(catchError(() => of({ orders: [], pagination: { total: 0 } }))),
        ordersRecent: this.orderService.listSellerOrders({ limit: 5 }).pipe(catchError(() => of({ orders: [], pagination: { total: 0 } }))),
        notifications: this.dashboardService.getUnreadNotificationsCount().pipe(catchError(() => of(0))),
        messages: this.dashboardService.getUnreadMessagesCount().pipe(catchError(() => of(0))),
        sellerSub: this.subscriptionService.getMySubscription('seller').pipe(catchError(() => of(null)))
      }).subscribe({
        next: ({ products, ordersPending, ordersRecent, notifications, messages, sellerSub }) => {
          this.sellerProductsCount.set(products.length);
          this.sellerOrdersPendingCount.set(ordersPending.pagination?.total ?? ordersPending.orders?.length ?? 0);
          this.sellerTotalStock.set(products.reduce((s, p) => s + (p.stock ?? 0), 0));
          this.sellerRecentOrders.set(
            (ordersRecent.orders ?? []).slice(0, 5).map((o) => ({
              id: o.id,
              total_amount: o.total_amount ?? 0,
              status: o.status ?? o.payment_status ?? '',
              created_at: o.created_at ?? ''
            }))
          );
          this.recentOrders.set(this.sellerRecentOrders());
          this.unreadNotifications.set(notifications);
          this.unreadMessages.set(messages);
          if (sellerSub?.status === 'active' && sellerSub?.planLabel) {
            this.sellerPlanLabel.set(sellerSub.planLabel);
          } else {
            this.sellerPlanLabel.set(null);
          }
          if (messages > 0) {
            this.newMessagesPopupCount.set(messages);
            if (this.popupTimeoutId != null) clearTimeout(this.popupTimeoutId);
            this.popupTimeoutId = setTimeout(() => {
              this.newMessagesPopupCount.set(null);
              this.popupTimeoutId = null;
            }, 4000);
          }
        },
        complete: () => this.loading.set(false)
      });
      return;
    }

    forkJoin({
      orders: this.dashboardService.getMyOrders().pipe(catchError(() => of([]))),
      favorites: this.dashboardService.getFavoritesCount().pipe(catchError(() => of(0))),
      notifications: this.dashboardService.getUnreadNotificationsCount().pipe(catchError(() => of(0))),
      messages: this.dashboardService.getUnreadMessagesCount().pipe(catchError(() => of(0))),
      premium: this.subscriptionService.getMySubscription('premium').pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ orders, favorites, notifications, messages, premium }) => {
        this.ordersCount.set(orders.length);
        this.recentOrders.set(orders.slice(0, 5));
        this.favoritesCount.set(favorites);
        this.unreadNotifications.set(notifications);
        this.unreadMessages.set(messages);
        const status = premium?.status;
        if (status === 'pending' || status === 'active' || status === 'rejected' || status === 'expired') {
          this.premiumStatus.set(status);
        } else {
          this.premiumStatus.set('none');
        }
        if (status === 'active' && premium?.planLabel) {
          this.premiumPlanLabel.set(premium.planLabel);
        } else {
          this.premiumPlanLabel.set(null);
        }
        if (messages > 0) {
          this.newMessagesPopupCount.set(messages);
          if (this.popupTimeoutId != null) clearTimeout(this.popupTimeoutId);
          this.popupTimeoutId = setTimeout(() => {
            this.newMessagesPopupCount.set(null);
            this.popupTimeoutId = null;
          }, 4000);
        }
      },
      complete: () => this.loading.set(false)
    });
  }
}
