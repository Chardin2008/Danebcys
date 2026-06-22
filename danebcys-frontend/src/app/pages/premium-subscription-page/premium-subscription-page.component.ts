import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { CardPayload, PremiumLevelCode, SubscriptionRecord, SubscriptionService } from '../../services/subscription.service';

interface PremiumPlanOption {
  code: PremiumLevelCode;
  title: string;
  subtitle: string;
  price: number;
}

@Component({
  selector: 'app-premium-subscription-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './premium-subscription-page.component.html',
  styleUrl: './premium-subscription-page.component.scss'
})
export class PremiumSubscriptionPageComponent implements OnInit, OnDestroy {
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly waitingAdmin = signal(false);
  readonly currentSubscription = signal<SubscriptionRecord | null>(null);

  readonly plans: PremiumPlanOption[] = [
    { code: 'premium', title: 'Premium', subtitle: 'Visibilite amelioree et plus de recommandations.', price: 79 },
    { code: 'premium_avancee', title: 'Premium avance', subtitle: 'Boost maximal et avantages exclusifs.', price: 129 },
    { code: 'etudiant', title: 'Premium etudiant', subtitle: 'Offre reservee aux etudiants avec justificatif.', price: 39 }
  ];

  selectedPlan: PremiumLevelCode = 'premium';
  studentProof = '';
  card = {
    holderName: '',
    cardNumber: '',
    expiryMonth: '',
    expiryYear: '',
    cvv: ''
  };

  ngOnInit(): void {
    if (this.authService.user()?.role === 'vendeur') {
      this.router.navigate(['/seller/subscription']);
      return;
    }
    this.loadSubscription();
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  submit(): void {
    if (this.selectedPlan === 'etudiant' && !this.studentProof.trim()) {
      this.error.set('Un justificatif est requis pour la formule etudiant.');
      return;
    }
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

    this.subscriptionService.createPremiumSubscription(this.selectedPlan, this.studentProof || null, payload).subscribe({
      next: (subscription) => {
        this.currentSubscription.set(subscription);
        this.waitingAdmin.set(true);
        this.message.set('Paiement enregistre. Votre formule premium est en attente de validation administrateur.');
        this.startPolling();
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || 'Impossible de soumettre la demande premium.');
      },
      complete: () => this.submitting.set(false)
    });
  }

  private loadSubscription(): void {
    this.loading.set(true);
    this.error.set(null);
    this.subscriptionService
      .getMySubscription('premium')
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (subscription) => {
          this.currentSubscription.set(subscription);
          if (subscription.status === 'pending') {
            this.waitingAdmin.set(true);
            this.startPolling();
          } else {
            this.waitingAdmin.set(false);
          }
          if (subscription.status === 'active' && subscription.planCode && !this.displayPlans.some((p) => p.code === this.selectedPlan)) {
            this.selectedPlan = this.displayPlans[0]?.code ?? this.selectedPlan;
          }
        },
        error: (err: { error?: { error?: string } }) => {
          this.error.set(err.error?.error || 'Impossible de charger la formule premium. Vérifiez que les services sont démarrés.');
        }
      });
  }

  private startPolling(): void {
    if (this.pollTimer) {
      return;
    }
    this.pollTimer = setInterval(() => {
      this.subscriptionService.getMySubscription('premium').subscribe({
        next: (subscription) => {
          this.currentSubscription.set(subscription);
          if (subscription.status === 'active') {
            this.waitingAdmin.set(false);
            this.message.set('Votre formule premium est active.');
            this.stopPolling();
            return;
          }
          if (subscription.status === 'rejected') {
            this.waitingAdmin.set(false);
            this.error.set('Votre demande premium a ete refusee. Vous pouvez soumettre une nouvelle demande.');
            this.stopPolling();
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

  /** Plans affichés : exclure le plan actuel si actif (pour éviter de souscrire deux fois au même). */
  get displayPlans(): PremiumPlanOption[] {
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
