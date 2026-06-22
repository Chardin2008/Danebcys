import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogCategoryNode } from '../../core/models';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';
import { ProductService } from '../../services/product.service';

@Component({
  selector: 'app-nav',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './nav.component.html',
  styleUrl: './nav.component.scss'
})
export class NavComponent implements OnInit {
  private readonly productService = inject(ProductService);
  readonly authService = inject(AuthService);
  readonly i18n = inject(I18nService);

  @Input() isSidebarOpen = false;
  @Output() menuToggle = new EventEmitter<void>();
  readonly categories = signal<CatalogCategoryNode[]>([]);

  ngOnInit(): void {
    this.productService.getCategories().subscribe({
      next: (categories) => this.categories.set(categories)
    });
  }

  t(key: string): string {
    return this.i18n.t(key);
  }
}
