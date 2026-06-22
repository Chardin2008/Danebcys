import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class CookieConsentService {
  readonly openModalFromLink = signal(false);

  openPreferences(): void {
    this.openModalFromLink.set(true);
  }

  closePreferences(): void {
    this.openModalFromLink.set(false);
  }
}
