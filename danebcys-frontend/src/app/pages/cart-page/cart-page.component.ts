import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { CartItem, CartService } from '../../services/cart.service';
import { I18nService } from '../../services/i18n.service';
import { CardDetails, OrderService } from '../../services/order.service';

@Component({
  selector: 'app-cart-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './cart-page.component.html',
  styleUrl: './cart-page.component.scss'
})
export class CartPageComponent {
  readonly cartService = inject(CartService);
  readonly authService = inject(AuthService);
  readonly orderService = inject(OrderService);
  readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  readonly checkoutInfo = signal<string | null>(null);
  readonly checkoutStep = signal<0 | 1 | 2 | 3>(0);
  readonly checkoutError = signal<string | null>(null);
  readonly lastOrderId = signal<string | null>(null);
  readonly submitting = signal(false);

  card: CardDetails = {
    cardNumber: '',
    expiryMonth: '',
    expiryYear: '',
    cvv: '',
    holderName: ''
  };

  t(key: string): string {
    return this.i18n.t(key);
  }

  increase(item: CartItem): void {
    this.cartService.updateQuantity(item, item.quantity + 1);
  }

  decrease(item: CartItem): void {
    this.cartService.updateQuantity(item, Math.max(1, item.quantity - 1));
  }

  remove(item: CartItem): void {
    this.cartService.removeItem(item);
  }

  startPayment(): void {
    if (!this.authService.isAuthenticated()) {
      this.checkoutInfo.set(this.t('cart.loginToCheckout'));
      this.router.navigate(['/login-client'], { queryParams: { redirect: '/cart' } });
      return;
    }
    this.checkoutStep.set(1);
    this.checkoutError.set(null);
  }

  goToCardForm(): void {
    this.checkoutStep.set(2);
    this.checkoutError.set(null);
  }

  backToCart(): void {
    this.checkoutStep.set(0);
    this.checkoutError.set(null);
  }

  submitPayment(): void {
    if (!this.card.holderName.trim() || !this.card.cardNumber.replace(/\s/g, '') || !this.card.expiryMonth || !this.card.expiryYear || !this.card.cvv) {
      this.checkoutError.set('Veuillez remplir tous les champs de la carte.');
      return;
    }
    const cardNum = this.card.cardNumber.replace(/\s/g, '');
    if (cardNum.length < 13 || cardNum.length > 19) {
      this.checkoutError.set('Numéro de carte invalide.');
      return;
    }
    if (this.card.cvv.length < 3 || this.card.cvv.length > 4) {
      this.checkoutError.set('CVV invalide.');
      return;
    }

    this.submitting.set(true);
    this.checkoutError.set(null);

    this.cartService.createOrder().subscribe({
      next: ({ orderId }) => {
        this.lastOrderId.set(orderId);
        this.orderService.submitPayment(orderId, this.card).subscribe({
          next: () => {
            this.checkoutStep.set(3);
            this.submitting.set(false);
          },
          error: (err: { error?: { error?: string }; message?: string }) => {
            this.checkoutError.set(err.error?.error || err.message || 'Erreur lors du paiement.');
            this.submitting.set(false);
          }
        });
      },
      error: (err: { error?: { error?: string }; message?: string }) => {
        this.checkoutError.set(err.error?.error || err.message || 'Erreur lors de la création de la commande.');
        this.submitting.set(false);
      }
    });
  }

  goToOrders(): void {
    this.router.navigate(['/orders']);
  }

  years(): number[] {
    const current = new Date().getFullYear();
    return Array.from({ length: 15 }, (_, i) => current + i);
  }

  /** Ne garde que les chiffres et formate le numéro de carte en 4-4-4-4. */
  onCardNumberInput(e: Event): void {
    const input = e.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 16);
    const formatted = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
    this.card.cardNumber = formatted;
  }

  /** CVV : uniquement des chiffres (max 4). */
  onCvvInput(e: Event): void {
    const input = e.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 4);
    this.card.cvv = digits;
  }
}
