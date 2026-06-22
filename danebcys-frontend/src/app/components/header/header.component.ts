import { CommonModule } from '@angular/common';
import { Component, EventEmitter, HostListener, Input, OnInit, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { CatalogCategoryNode, ProductSuggestion } from '../../core/models';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { I18nService } from '../../services/i18n.service';
import { ProductService } from '../../services/product.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss'
})
export class HeaderComponent implements OnInit {
  private readonly productService = inject(ProductService);
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);
  readonly cartService = inject(CartService);
  readonly i18n = inject(I18nService);

  @Input() isDarkMode = false;
  @Output() menuToggle = new EventEmitter<void>();
  @Output() themeToggle = new EventEmitter<void>();

  readonly categories = signal<CatalogCategoryNode[]>([]);
  readonly suggestions = signal<ProductSuggestion[]>([]);
  readonly accountMenuOpen = signal(false);

  query = '';
  selectedCategoryId = '';
  private searchDebounce?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.productService.getCategories().subscribe({
      next: (categories) => this.categories.set(categories)
    });

    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((event) => {
        if (event.urlAfterRedirects.startsWith('/product/')) {
          this.query = '';
          this.suggestions.set([]);
        }
      });
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  flattenCategories(): Array<{ id: string; name: string }> {
    const flat: Array<{ id: string; name: string }> = [];
    for (const category of this.categories()) {
      if (category.children?.length) {
        for (const child of category.children) {
          flat.push({ id: child.id, name: child.name });
        }
      }
    }
    return flat;
  }

  onSearchInput(): void {
    if (this.searchDebounce) {
      clearTimeout(this.searchDebounce);
    }
    this.searchDebounce = setTimeout(() => {
      if (this.query.trim().length < 2) {
        this.suggestions.set([]);
        return;
      }
      this.productService.getSuggestions(this.query.trim()).subscribe({
        next: (suggestions) => this.suggestions.set(suggestions)
      });
    }, 250);
  }

  search(): void {
    this.suggestions.set([]);
    const queryParams: Record<string, string> = {};
    if (this.query.trim()) queryParams['q'] = this.query.trim();
    if (this.selectedCategoryId) queryParams['categoryId'] = this.selectedCategoryId;
    this.router.navigate(['/search'], { queryParams });
  }

  selectSuggestion(suggestion: ProductSuggestion): void {
    this.query = suggestion.title;
    this.search();
  }

  changeLanguage(value: 'fr' | 'en'): void {
    this.i18n.setLanguage(value);
  }

  logout(): void {
    this.authService.logout();
  }

  toggleAccountMenu(event: Event): void {
    event.stopPropagation();
    this.accountMenuOpen.update((v) => !v);
  }

  closeAccountMenu(): void {
    this.accountMenuOpen.set(false);
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    this.closeAccountMenu();
  }
}
