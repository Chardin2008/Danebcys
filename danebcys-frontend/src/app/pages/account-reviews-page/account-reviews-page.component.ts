import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { API_BASE_URL } from '../../core/api.constants';
import { I18nService } from '../../services/i18n.service';

export interface UserReview {
  id: string;
  productId: string;
  productTitle?: string;
  rating: number;
  comment?: string;
  createdAt: string;
}

@Component({
  selector: 'app-account-reviews-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './account-reviews-page.component.html',
  styleUrl: './account-reviews-page.component.scss'
})
export class AccountReviewsPageComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly i18n = inject(I18nService);

  readonly reviews = signal<UserReview[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.loadReviews();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  loadReviews(): void {
    this.loading.set(true);
    this.error.set(null);
    this.http.get<{ reviews?: UserReview[] }>(`${API_BASE_URL}/products/reviews/me`).subscribe({
      next: (r) => this.reviews.set(r.reviews ?? []),
      error: (err) => {
        if (err.status === 404 || err.status === 501) {
          this.reviews.set([]);
        } else {
          this.error.set(err.error?.error ?? this.t('auth.error'));
        }
      },
      complete: () => this.loading.set(false)
    });
  }
}
