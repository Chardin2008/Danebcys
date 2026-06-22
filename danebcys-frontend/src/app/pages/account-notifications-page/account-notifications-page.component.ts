import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Notification, NotificationService } from '../../services/notification.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-account-notifications-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './account-notifications-page.component.html',
  styleUrl: './account-notifications-page.component.scss'
})
export class AccountNotificationsPageComponent implements OnInit {
  private readonly notificationService = inject(NotificationService);
  readonly i18n = inject(I18nService);

  readonly notifications = signal<Notification[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly hasUnreadNotifications = computed(() =>
    this.notifications().some((n) => !n.isRead)
  );

  ngOnInit(): void {
    this.loadNotifications();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  loadNotifications(): void {
    this.loading.set(true);
    this.notificationService.list(1, 50).subscribe({
      next: (r) => this.notifications.set(r.notifications ?? []),
      error: () => this.error.set(this.t('auth.error')),
      complete: () => this.loading.set(false)
    });
  }

  markRead(n: Notification): void {
    if (n.isRead) return;
    this.notificationService.markRead(n.id).subscribe({
      next: () => this.loadNotifications(),
      error: () => this.error.set(this.t('auth.error'))
    });
  }

  markAllRead(): void {
    this.notificationService.markAllRead().subscribe({
      next: () => this.loadNotifications(),
      error: () => this.error.set(this.t('auth.error'))
    });
  }
}
