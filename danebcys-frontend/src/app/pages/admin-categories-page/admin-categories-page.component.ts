import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CatalogCategoryNode } from '../../core/models';
import { ProductService } from '../../services/product.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-admin-categories-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin-categories-page.component.html',
  styleUrl: './admin-categories-page.component.scss'
})
export class AdminCategoriesPageComponent implements OnInit {
  private readonly productService = inject(ProductService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly categories = signal<CatalogCategoryNode[]>([]);
  readonly adding = signal(false);
  readonly processingId = signal<string | null>(null);

  newCategoryName = '';
  newCategoryParentId = '';

  ngOnInit(): void {
    this.load();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.productService.getCategories().subscribe({
      next: (list) => this.categories.set(list),
      error: (err) => this.error.set(err.error?.error ?? 'Impossible de charger les catégories.'),
      complete: () => this.loading.set(false)
    });
  }

  addCategory(): void {
    const name = this.newCategoryName.trim();
    if (!name) return;

    this.adding.set(true);
    this.error.set(null);
    const parentId = this.newCategoryParentId?.trim() || null;
    this.productService.createCategory(name, parentId).subscribe({
      next: () => {
        this.newCategoryName = '';
        this.newCategoryParentId = '';
        this.load();
      },
      error: (err) => this.error.set(err.error?.error ?? 'Impossible de créer la catégorie.'),
      complete: () => this.adding.set(false)
    });
  }

  deleteCategory(id: string, name: string): void {
    if (!confirm(`Supprimer la catégorie « ${name} » ?`)) return;

    this.processingId.set(id);
    this.error.set(null);
    this.productService.deleteCategory(id).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(err.error?.error ?? 'Impossible de supprimer la catégorie.'),
      complete: () => this.processingId.set(null)
    });
  }

  /** Liste plate pour le select parent (parents + enfants) */
  parentOptions(): Array<{ id: string; name: string; indent: string }> {
    const opts: Array<{ id: string; name: string; indent: string }> = [
      { id: '', name: '— Catégorie racine (sans parent) —', indent: '' }
    ];
    for (const p of this.categories()) {
      opts.push({ id: p.id, name: p.name, indent: '' });
      for (const c of p.children ?? []) {
        opts.push({ id: c.id, name: c.name, indent: '  ' });
      }
    }
    return opts;
  }
}
