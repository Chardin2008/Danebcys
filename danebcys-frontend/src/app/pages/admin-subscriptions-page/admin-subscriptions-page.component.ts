import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SubscriptionRecord, SubscriptionService } from '../../services/subscription.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-admin-subscriptions-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './admin-subscriptions-page.component.html',
  styleUrl: './admin-subscriptions-page.component.scss'
})
export class AdminSubscriptionsPageComponent implements OnInit {
  private readonly subscriptionService = inject(SubscriptionService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly subscriptions = signal<SubscriptionRecord[]>([]);
  readonly processingId = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.subscriptionService.listPendingSubscriptions(1, 50).subscribe({
      next: (list) => this.subscriptions.set(list),
      error: (err) => this.error.set(err.error?.error ?? 'Impossible de charger les demandes.'),
      complete: () => this.loading.set(false)
    });
  }

  approve(id: string): void {
    this.processingId.set(id);
    this.subscriptionService.approveSubscription(id).subscribe({
      next: () => this.subscriptions.update((list) => list.filter((s) => s.id !== id)),
      error: (err) => this.error.set(err.error?.error ?? 'Échec de validation.'),
      complete: () => this.processingId.set(null)
    });
  }

  reject(id: string): void {
    this.processingId.set(id);
    this.subscriptionService.rejectSubscription(id).subscribe({
      next: () => this.subscriptions.update((list) => list.filter((s) => s.id !== id)),
      error: (err) => this.error.set(err.error?.error ?? 'Échec du refus.'),
      complete: () => this.processingId.set(null)
    });
  }
}
