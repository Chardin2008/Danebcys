import { Component, OnDestroy, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CookieConsentComponent } from './components/cookie-consent/cookie-consent.component';
import { FooterComponent } from './components/footer/footer.component';
import { HeaderComponent } from './components/header/header.component';
import { NavComponent } from './components/nav/nav.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HeaderComponent, NavComponent, FooterComponent, CookieConsentComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit, OnDestroy {
  isSidebarOpen = false;
  isDarkMode = false;
  isInitialLoading = true;
  private loaderTimeout?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.applyTheme(false);
    this.loaderTimeout = setTimeout(() => {
      this.isInitialLoading = false;
    }, 1500);
  }

  ngOnDestroy(): void {
    if (this.loaderTimeout) {
      clearTimeout(this.loaderTimeout);
    }
    document.body.style.overflow = 'auto';
  }

  toggleMenu(): void {
    this.isSidebarOpen = !this.isSidebarOpen;
    document.body.style.overflow = this.isSidebarOpen ? 'hidden' : 'auto';
  }

  toggleTheme(): void {
    this.applyTheme(!this.isDarkMode);
  }

  private applyTheme(darkMode: boolean): void {
    this.isDarkMode = darkMode;
    const html = document.documentElement;
    html.classList.toggle('dark', darkMode);
    html.classList.toggle('light', !darkMode);
  }
}
