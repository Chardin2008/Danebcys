import { Component, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { I18nService } from '../../services/i18n.service';
import { CookieConsentService } from '../../services/cookie-consent.service';

const STORAGE_KEY = 'cookie_consent';

@Component({
  selector: 'app-cookie-consent',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './cookie-consent.component.html',
  styleUrl: './cookie-consent.component.scss'
})
export class CookieConsentComponent {
  readonly i18n = inject(I18nService);
  readonly cookieService = inject(CookieConsentService);

  readonly visible = signal(true);
  readonly showModal = signal(false);

  constructor() {
    const stored = this.getStoredChoice();
    if (stored !== null) {
      this.visible.set(false);
    }
    effect(() => {
      if (this.cookieService.openModalFromLink()) {
        this.showModal.set(true);
      }
    });
  }

  private getStoredChoice(): 'accepted' | 'refused' | null {
    if (typeof localStorage === 'undefined') return null;
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'accepted' || v === 'refused') return v;
    return null;
  }

  accept(): void {
    localStorage.setItem(STORAGE_KEY, 'accepted');
    this.visible.set(false);
    this.showModal.set(false);
  }

  refuse(): void {
    localStorage.setItem(STORAGE_KEY, 'refused');
    this.visible.set(false);
    this.showModal.set(false);
  }

  openModal(): void {
    this.showModal.set(true);
  }

  closeModal(): void {
    this.showModal.set(false);
    this.cookieService.closePreferences();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }
}
