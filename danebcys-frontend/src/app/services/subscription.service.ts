import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, timeout, catchError, of } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';

/** Timeout pour les appels subscriptions (évite le blocage "Chargement...") */
const SUBSCRIPTION_TIMEOUT_MS = 8000;

export type SubscriptionType = 'premium' | 'seller';
export type SellerPlanCode = 'seller_starter' | 'seller_growth' | 'seller_pro';
export type PremiumLevelCode = 'premium' | 'premium_avancee' | 'etudiant';

export interface SubscriptionRecord {
  id: string | null;
  userId: string;
  subscriptionType: SubscriptionType;
  premiumLevel: string;
  sellerPlan: string | null;
  planCode: string | null;
  planLabel: string | null;
  billingCycle: string | null;
  planAmountEur: number;
  status: string;
  paymentStatus: string | null;
  paymentMethod: string | null;
  cardLast4: string | null;
  cardHolder: string | null;
  startDate: string | null;
  endDate: string | null;
  studentProof: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CardPayload {
  paymentMethod: 'card';
  cardNumber: string;
  expiryMonth: string;
  expiryYear: string;
  cvv: string;
  holderName: string;
}

@Injectable({
  providedIn: 'root'
})
export class SubscriptionService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = API_BASE_URL;

  getMySubscription(type: SubscriptionType): Observable<SubscriptionRecord> {
    const params = new HttpParams().set('type', type);
    return this.http
      .get<{ subscription: SubscriptionRecord }>(`${this.apiBase}/subscriptions/me`, { params })
      .pipe(
        timeout(SUBSCRIPTION_TIMEOUT_MS),
        map((response) => response.subscription),
        catchError((err) => {
          console.warn('[SubscriptionService] getMySubscription error:', err?.message || err);
          return of({
            id: null,
            userId: '',
            subscriptionType: type,
            premiumLevel: 'none',
            sellerPlan: null,
            planCode: null,
            planLabel: null,
            billingCycle: null,
            planAmountEur: 0,
            status: 'none',
            paymentStatus: null,
            paymentMethod: null,
            cardLast4: null,
            cardHolder: null,
            startDate: null,
            endDate: null,
            studentProof: null,
            createdAt: null,
            updatedAt: null
          } as SubscriptionRecord);
        })
      );
  }

  createSellerSubscription(plan: SellerPlanCode, card: CardPayload): Observable<SubscriptionRecord> {
    return this.http
      .post<{ subscription: SubscriptionRecord }>(`${this.apiBase}/subscriptions`, {
        subscriptionType: 'seller',
        sellerPlan: plan,
        billingCycle: 'annual',
        ...card
      })
      .pipe(map((response) => response.subscription));
  }

  createPremiumSubscription(level: PremiumLevelCode, studentProof: string | null, card: CardPayload): Observable<SubscriptionRecord> {
    return this.http
      .post<{ subscription: SubscriptionRecord }>(`${this.apiBase}/subscriptions`, {
        subscriptionType: 'premium',
        premiumLevel: level,
        studentProof: studentProof || undefined,
        billingCycle: 'monthly',
        ...card
      })
      .pipe(map((response) => response.subscription));
  }

  listPendingSubscriptions(page = 1, limit = 20): Observable<SubscriptionRecord[]> {
    const params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    return this.http
      .get<{ subscriptions: SubscriptionRecord[] }>(`${this.apiBase}/users/admin/subscriptions/pending`, { params })
      .pipe(map((response) => response.subscriptions ?? []));
  }

  approveSubscription(id: string): Observable<SubscriptionRecord> {
    return this.http
      .put<{ subscription: SubscriptionRecord }>(`${this.apiBase}/users/admin/subscriptions/${id}/approve`, {})
      .pipe(map((response) => response.subscription));
  }

  rejectSubscription(id: string): Observable<SubscriptionRecord> {
    return this.http
      .put<{ subscription: SubscriptionRecord }>(`${this.apiBase}/users/admin/subscriptions/${id}/reject`, {})
      .pipe(map((response) => response.subscription));
  }
}
