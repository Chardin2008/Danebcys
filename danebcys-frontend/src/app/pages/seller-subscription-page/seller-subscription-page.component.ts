import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { CardPayload, SellerPlanCode, SubscriptionRecord, SubscriptionService } from '../../services/subscription.service';

interface SellerPlanOption {
  code: SellerPlanCode;
  title: string;
  subtitle: string;
  price: number;
}

@Component({
  selector: 'app-seller-subscription-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './seller-subscription-page.component.html',
  styleUrl: './seller-subscription-page.component.scss'
})
export class SellerSubscriptionPageComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly router = inject(Router);
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly waitingAdmin = signal(false);
  readonly currentSubscription = signal<SubscriptionRecord | null>(null);

  readonly plans: SellerPlanOption[] = [
    {
      code: 'seller_starter',
      title: 'Starter annuel',
      subtitle: 'Jusqu a 50 annonces, support standard.',
      price: 149
    },
    {
      code: 'seller_growth',
      title: 'Growth annuel',
      subtitle: 'Jusqu a 500 annonces, priorite sur les ventes flash.',
      price: 299
    },
    {
      code: 'seller_pro',
      title: 'Pro annuel',
      subtitle: 'Annonces illimitees, support prioritaire et analytics avances.',
      price: 499
    }
  ];

  selectedPlan = this.plans[0].code;

  card = {
    holderName: '',
    cardNumber: '',
    expiryMonth: '',
    expiryYear: '',
    cvv: ''
  };

  ngOnInit(): void {
    if (!this.ensureAccess()) {
      return;
    }
    this.loadSubscription();
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  submit(): void {
    if (!this.validateCard()) {
      return;
    }

    const payload: CardPayload = {
      paymentMethod: 'card',
      cardNumber: this.card.cardNumber.replace(/\s/g, ''),
      expiryMonth: this.card.expiryMonth,
      expiryYear: this.card.expiryYear,
      cvv: this.card.cvv,
      holderName: this.card.holderName
    };

    this.submitting.set(true);
    this.error.set(null);
    this.message.set(null);

    this.subscriptionService.createSellerSubscription(this.selectedPlan, payload).subscribe({
      next: (subscription) => {
        this.currentSubscription.set(subscription);
        this.waitingAdmin.set(true);
        this.message.set('Paiement enregistre. Un administrateur doit valider votre formule vendeur.');
        this.startPolling();
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || 'Impossible d enregistrer la demande.');
      },
      complete: () => this.submitting.set(false)
    });
  }

  private ensureAccess(): boolean {
    if (!this.authService.isAuthenticated()) {
      this.router.navigate(['/login-vendeur'], { queryParams: { redirect: '/seller/subscription' } });
      return false;
    }

    const user = this.authService.user();
    if (!user?.emailVerified) {
      this.router.navigate(['/verify-email'], { queryParams: { redirect: '/seller/subscription', flow: 'seller' } });
      return false;
    }

    // Ne pas rediriger les vendeurs ici : loadSubscription() gère la redirection
    // si abonnement actif. Sinon ils doivent rester pour choisir/voir leur formule.
    return true;
  }

  private loadSubscription(): void {
    this.loading.set(true);
    this.error.set(null);

    // Fallback : si l'appel bloque, afficher le formulaire après 10s
    const fallbackTimer = setTimeout(() => {
      if (this.loading()) {
        this.loading.set(false);
        this.error.set('Connexion lente. Si le problème persiste, vérifiez que les services backend sont démarrés.');
      }
    }, 10000);

    this.subscriptionService
      .getMySubscription('seller')
      .pipe(finalize(() => {
        clearTimeout(fallbackTimer);
        this.loading.set(false);
      }))
      .subscribe({
        next: (subscription) => {
          if (subscription.status === 'none' && !subscription.userId) {
            this.error.set('Impossible de contacter le service abonnements. Vérifiez que les services backend sont démarrés.');
          }
          this.currentSubscription.set(subscription);
          const pending = subscription.status === 'pending';
          this.waitingAdmin.set(pending);
          if (pending) {
            this.message.set('Demande en cours de validation admin. Vous serez redirigé automatiquement après validation.');
            this.startPolling();
          }
          if (subscription.status === 'active') {
            if (subscription.planCode && !this.displayPlans.some((p) => p.code === this.selectedPlan)) {
              this.selectedPlan = this.displayPlans[0]?.code ?? this.selectedPlan;
            }
            this.tryRedirectToSellerDashboard();
          }
        },
        error: (err: { error?: { error?: string } }) => {
          this.error.set(err.error?.error || 'Impossible de charger votre formule vendeur. Vérifiez que les services sont démarrés.');
        }
      });
  }

  private tryRedirectToSellerDashboard(): void {
    this.authService.fetchMe().subscribe({
      next: (user) => {
        if (user?.role === 'vendeur') {
          this.stopPolling();
          this.router.navigate(['/seller/dashboard']);
        }
      }
    });
  }

  private startPolling(): void {
    if (this.pollTimer) {
      return;
    }
    this.pollTimer = setInterval(() => {
      this.subscriptionService.getMySubscription('seller').subscribe({
        next: (subscription) => {
          this.currentSubscription.set(subscription);
          if (subscription.status === 'active') {
            this.tryRedirectToSellerDashboard();
            return;
          }
          if (subscription.status === 'rejected') {
            this.waitingAdmin.set(false);
            this.stopPolling();
            this.error.set('Votre demande vendeur a ete refusee. Vous pouvez soumettre une nouvelle demande.');
          }
        }
      });
    }, 8000);
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private validateCard(): boolean {
    const digits = (this.card.cardNumber || '').replace(/\D/g, '');
    const holder = (this.card.holderName || '').trim();
    const month = String(this.card.expiryMonth ?? '').trim();
    const year = String(this.card.expiryYear ?? '').trim();
    const cvv = (this.card.cvv || '').trim();

    if (!holder || !digits || !month || !year || !cvv) {
      this.error.set('Veuillez renseigner toutes les informations de carte.');
      return false;
    }
    if (digits.length < 13 || digits.length > 19) {
      this.error.set('Numero de carte invalide.');
      return false;
    }
    if (cvv.length < 3 || cvv.length > 4) {
      this.error.set('CVV invalide.');
      return false;
    }
    return true;
  }

  years(): number[] {
    const current = new Date().getFullYear();
    return Array.from({ length: 15 }, (_, i) => current + i);
  }

  /** Plans affichés : exclure le plan actuel si actif. */
  get displayPlans(): SellerPlanOption[] {
    const sub = this.currentSubscription();
    if (!sub || sub.status !== 'active' || !sub.planCode) {
      return this.plans;
    }
    return this.plans.filter((p) => p.code !== sub.planCode);
  }

  hasActivePlan(): boolean {
    const sub = this.currentSubscription();
    return !!(sub && sub.status === 'active');
  }

  /** Numéro de carte : uniquement des chiffres, format 4-4-4-4. */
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
