import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';
import { SubscriptionService } from '../../services/subscription.service';
import { HttpClient } from '@angular/common/http';
import { API_BASE_URL } from '../../core/api.constants';

@Component({
  selector: 'app-account-security-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './account-security-page.component.html',
  styleUrl: './account-security-page.component.scss'
})
export class AccountSecurityPageComponent {
  private readonly authService = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly subscriptionService = inject(SubscriptionService);
  readonly i18n = inject(I18nService);

  readonly premiumSubscription = signal<{ planLabel: string; startDate: string | null; endDate: string | null } | null>(null);
  readonly sellerSubscription = signal<{ planLabel: string; startDate: string | null; endDate: string | null } | null>(null);

  username = '';
  firstName = '';
  lastName = '';
  phone = '';
  country = '';
  currentPassword = '';
  newPassword = '';
  confirmPassword = '';
  readonly loading = signal(false);
  readonly loadingPassword = signal(false);
  readonly loadingRevoke = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  constructor() {
    const u = this.authService.user();
    if (u) {
      this.username = u.username ?? '';
      this.firstName = u.firstName ?? '';
      this.lastName = u.lastName ?? '';
      this.phone = u.phone ?? '';
      this.country = u.country ?? '';
    }
    this.subscriptionService.getMySubscription('premium').subscribe((sub) => {
      if (sub.status === 'active' && sub.planLabel) {
        this.premiumSubscription.set({ planLabel: sub.planLabel, startDate: sub.startDate, endDate: sub.endDate });
      }
    });
    this.subscriptionService.getMySubscription('seller').subscribe((sub) => {
      if (sub.status === 'active' && sub.planLabel) {
        this.sellerSubscription.set({ planLabel: sub.planLabel, startDate: sub.startDate, endDate: sub.endDate });
      }
    });
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  saveProfile(): void {
    this.loading.set(true);
    this.error.set(null);
    this.success.set(null);
    this.http
      .put<{ user: unknown }>(`${API_BASE_URL}/users/me`, {
        username: this.username.trim() || undefined,
        firstName: this.firstName.trim() || undefined,
        lastName: this.lastName.trim() || undefined,
        phone: this.phone.trim() || undefined,
        country: this.country.trim() || undefined
      })
      .subscribe({
        next: (r) => {
          this.authService.fetchMe().subscribe();
          this.success.set('Profil mis à jour.');
        },
        error: (err) => this.error.set(err.error?.error ?? this.t('auth.error')),
        complete: () => this.loading.set(false)
      });
  }

  changePassword(): void {
    if (this.newPassword !== this.confirmPassword) {
      this.error.set('Les mots de passe ne correspondent pas.');
      return;
    }
    if (this.newPassword.length < 8) {
      this.error.set('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    this.loadingPassword.set(true);
    this.error.set(null);
    this.success.set(null);
    this.authService.changePassword(this.currentPassword, this.newPassword).subscribe({
      next: () => {
        this.success.set('Mot de passe modifié avec succès.');
        this.currentPassword = '';
        this.newPassword = '';
        this.confirmPassword = '';
      },
      error: (err) => this.error.set(err.error?.error ?? this.t('auth.error')),
      complete: () => this.loadingPassword.set(false)
    });
  }

  revokeOtherSessions(): void {
    if (!confirm('Voulez-vous fermer toutes les autres sessions ? Vous resterez connecté sur cet appareil.')) return;
    this.loadingRevoke.set(true);
    this.error.set(null);
    this.authService.revokeOtherSessions().subscribe({
      next: () => this.success.set('Toutes les autres sessions ont été fermées.'),
      error: (err) => this.error.set(err.error?.error ?? this.t('auth.error')),
      complete: () => this.loadingRevoke.set(false)
    });
  }

  deleteAccount(): void {
    if (!confirm('Êtes-vous sûr de vouloir supprimer votre compte ? Cette action est irréversible.')) return;
    this.loading.set(true);
    this.http.delete(`${API_BASE_URL}/users/me`).subscribe({
      next: () => {
        this.authService.logout();
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.error.set(err.error?.error ?? this.t('auth.error'));
        this.loading.set(false);
      }
    });
  }
}
