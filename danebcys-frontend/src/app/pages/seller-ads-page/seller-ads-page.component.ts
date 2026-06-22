import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ProductCard } from '../../core/models';
import { AuthService } from '../../services/auth.service';
import { ProductService } from '../../services/product.service';
import { CatalogCategoryNode } from '../../core/models';

@Component({
  selector: 'app-seller-ads-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './seller-ads-page.component.html',
  styleUrl: './seller-ads-page.component.scss'
})
export class SellerAdsPageComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly productService = inject(ProductService);
  private readonly router = inject(Router);

  readonly products = signal<ProductCard[]>([]);
  readonly categories = signal<CatalogCategoryNode[]>([]);
  readonly loading = signal(true);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly showForm = signal(false);
  readonly editingProduct = signal<ProductCard | null>(null);
  readonly discountByProduct = signal<Record<string, number>>({});
  readonly stockByProduct = signal<Record<string, number>>({});

  formProduct = {
    title: '',
    description: '',
    price: 0,
    stock: 0,
    categoryId: '',
    city: '',
    country: 'France',
    images: [] as string[]
  };

  readonly submitting = signal(false);

  ngOnInit(): void {
    if (!this.ensureAccess()) return;
    this.loadProducts();
    this.loadCategories();
  }

  private ensureAccess(): boolean {
    if (!this.authService.isAuthenticated()) {
      this.router.navigate(['/login-vendeur'], { queryParams: { redirect: '/seller/ads' } });
      return false;
    }
    if (!this.authService.user()?.emailVerified) {
      this.router.navigate(['/verify-email'], { queryParams: { redirect: '/seller/ads', flow: 'seller' } });
      return false;
    }
    if (this.authService.user()?.role !== 'vendeur') {
      this.router.navigate(['/seller/subscription']);
      return false;
    }
    return true;
  }

  private loadProducts(): void {
    this.loading.set(true);
    this.error.set(null);
    this.productService.getMyAds().subscribe({
      next: (list) => {
        this.products.set(list);
        const stockMap: Record<string, number> = {};
        const discountMap: Record<string, number> = {};
        list.forEach((p) => {
          stockMap[p.productId] = p.stock;
          discountMap[p.productId] = p.flashSaleDiscountPercent ?? 10;
        });
        this.stockByProduct.set(stockMap);
        this.discountByProduct.set(discountMap);
      },
      error: (err: { error?: { error?: string } }) => this.error.set(err.error?.error || 'Erreur chargement'),
      complete: () => this.loading.set(false)
    });
  }

  private loadCategories(): void {
    this.productService.getCategories().subscribe({
      next: (tree) => this.categories.set(this.flattenCategories(tree)),
      error: () => {}
    });
  }

  private flattenCategories(nodes: CatalogCategoryNode[]): CatalogCategoryNode[] {
    const out: CatalogCategoryNode[] = [];
    const visit = (n: CatalogCategoryNode) => {
      out.push(n);
      n.children?.forEach(visit);
    };
    nodes.forEach(visit);
    return out;
  }

  openCreate(): void {
    this.editingProduct.set(null);
    this.formProduct = {
      title: '',
      description: '',
      price: 0,
      stock: 0,
      categoryId: '',
      city: '',
      country: 'France',
      images: []
    };
    this.showForm.set(true);
    this.error.set(null);
  }

  openEdit(product: ProductCard): void {
    this.editingProduct.set(product);
    this.formProduct = {
      title: product.title,
      description: product.description || '',
      price: product.price,
      stock: product.stock,
      categoryId: product.categoryId || '',
      city: product.city || '',
      country: product.country || 'France',
      images: product.images ? [...product.images] : []
    };
    this.showForm.set(true);
    this.error.set(null);
  }

  closeForm(): void {
    this.showForm.set(false);
    this.editingProduct.set(null);
  }

  removeImage(index: number): void {
    this.formProduct.images = this.formProduct.images.filter((_, i) => i !== index);
  }

  onImagesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (!files || files.length === 0) return;
    const maxSize = 2 * 1024 * 1024;
    const maxTotal = 10;
    const currentCount = this.formProduct.images.length;
    const slotsLeft = Math.max(0, maxTotal - currentCount);
    if (slotsLeft === 0) return;
    const toRead: File[] = [];
    for (let i = 0; i < Math.min(files.length, slotsLeft); i++) {
      const file = files[i];
      if (file.type.startsWith('image/') && file.size <= maxSize) toRead.push(file);
    }
    input.value = '';
    if (toRead.length === 0) return;
    const results: string[] = [];
    let done = 0;
    toRead.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const data = reader.result as string;
        if (data) results.push(data);
        done++;
        if (done === toRead.length) {
          this.formProduct.images = [...this.formProduct.images, ...results].slice(0, maxTotal);
        }
      };
      reader.readAsDataURL(file);
    });
  }

  saveProduct(): void {
    const form = this.formProduct;
    if (!form.title.trim() || form.title.length < 3) {
      this.error.set('Titre requis (min 3 caractères)');
      return;
    }
    if (form.price < 0) {
      this.error.set('Prix invalide');
      return;
    }
    const editing = this.editingProduct();
    if (!editing && form.images.length < 3) {
      this.error.set('Minimum 3 photos requises pour créer une annonce');
      return;
    }

    this.submitting.set(true);
    this.error.set(null);

    const payload = {
      title: form.title.trim(),
      description: form.description || '',
      price: form.price,
      stock: Math.max(0, form.stock),
      categoryId: form.categoryId || undefined,
      city: form.city || '',
      country: form.country || 'France',
      images: form.images
    };

    const obs = editing
      ? this.productService.updateProduct(editing.productId, payload)
      : this.productService.createProduct(payload);

    obs.subscribe({
      next: (updated) => {
        if (editing) {
          this.products.update((list) =>
            list.map((p) => (p.productId === updated.productId ? updated : p))
          );
        } else {
          this.products.update((list) => [updated, ...list]);
        }
        this.closeForm();
        this.message.set(editing ? 'Annonce mise à jour' : 'Annonce créée');
        setTimeout(() => this.message.set(null), 3000);
      },
      error: (err: { error?: { error?: string } }) =>
        this.error.set(err.error?.error || 'Erreur enregistrement'),
      complete: () => this.submitting.set(false)
    });
  }

  deleteProduct(product: ProductCard): void {
    if (!confirm(`Supprimer "${product.title}" ?`)) return;
    this.productService.deleteProduct(product.productId).subscribe({
      next: () => {
        this.products.update((list) => list.filter((p) => p.productId !== product.productId));
        this.message.set('Annonce supprimée');
        setTimeout(() => this.message.set(null), 3000);
      },
      error: (err: { error?: { error?: string } }) =>
        this.error.set(err.error?.error || 'Erreur suppression')
    });
  }

  updateStock(product: ProductCard, newStock: number): void {
    const v = Math.max(0, Math.round(newStock));
    this.stockByProduct.update((m) => ({ ...m, [product.productId]: v }));
    this.productService.updateProduct(product.productId, { stock: v }).subscribe({
      next: (updated) => {
        this.products.update((list) =>
          list.map((p) => (p.productId === updated.productId ? updated : p))
        );
      },
      error: (err: { error?: { error?: string } }) =>
        this.error.set(err.error?.error || 'Erreur mise à jour stock')
    });
  }

  setDiscountInput(productId: string, value: number): void {
    this.discountByProduct.update((m) => ({ ...m, [productId]: value }));
  }

  getDiscountInput(product: ProductCard): number {
    const v = this.discountByProduct()[product.productId];
    if (Number.isFinite(v)) return v;
    return product.flashSaleDiscountPercent ?? 10;
  }

  enableFlashSale(product: ProductCard): void {
    const discount = Number(this.getDiscountInput(product));
    if (!Number.isInteger(discount) || discount < 1 || discount > 90) {
      this.error.set('Réduction entre 1 et 90 %');
      return;
    }
    this.error.set(null);
    this.productService.enableFlashSale(product.productId, discount).subscribe({
      next: (updated) => {
        this.products.update((list) =>
          list.map((p) => (p.productId === updated.productId ? updated : p))
        );
        this.message.set('Vente flash activée');
        setTimeout(() => this.message.set(null), 3000);
      },
      error: (err: { error?: { error?: string } }) =>
        this.error.set(err.error?.error || 'Erreur')
    });
  }

  disableFlashSale(product: ProductCard): void {
    this.error.set(null);
    this.productService.disableFlashSale(product.productId).subscribe({
      next: (updated) => {
        this.products.update((list) =>
          list.map((p) => (p.productId === updated.productId ? updated : p))
        );
        this.message.set('Vente flash désactivée');
        setTimeout(() => this.message.set(null), 3000);
      },
      error: (err: { error?: { error?: string } }) =>
        this.error.set(err.error?.error || 'Erreur')
    });
  }

  getStockDisplay(product: ProductCard): number {
    const v = this.stockByProduct()[product.productId];
    return v !== undefined ? v : product.stock;
  }

  getProductImage(product: ProductCard): string {
    const img = product.images?.[0];
    return img?.trim() ? img : 'https://placehold.co/600x400?text=Produit';
  }
}
