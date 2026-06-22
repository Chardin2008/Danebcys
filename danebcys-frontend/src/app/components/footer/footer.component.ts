import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CookieConsentService } from '../../services/cookie-consent.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.scss'
})
export class FooterComponent {
  private readonly cookieService = inject(CookieConsentService);
  readonly i18n = inject(I18nService);

  t(key: string): string {
    return this.i18n.t(key);
  }

  openCookiePreferences(event: Event): void {
    event.preventDefault();
    this.cookieService.openPreferences();
  }

  /**
   * Remonte en tête de page sur n’importe quelle route (fenêtre + document).
   */
  scrollToTop(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    const opts: ScrollToOptions = { top: 0, left: 0, behavior: 'smooth' };
    try {
      window.scrollTo(opts);
    } catch {
      window.scrollTo(0, 0);
    }
    try {
      document.documentElement.scrollTo(opts);
    } catch {
      document.documentElement.scrollTop = 0;
    }
    try {
      document.body.scrollTo(opts);
    } catch {
      document.body.scrollTop = 0;
    }
  }
}
