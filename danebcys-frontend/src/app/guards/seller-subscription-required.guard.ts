import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, catchError, of, switchMap } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { SubscriptionService } from '../services/subscription.service';

/**
 * Bloque l'accès aux routes pour les vendeurs qui n'ont pas choisi/validé une formule.
 * Les utilisateurs avec role !== 'vendeur' (clients) passent sans restriction.
 * Les vendeurs sans abonnement actif sont redirigés vers /seller/subscription.
 */
export const sellerSubscriptionRequiredGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const subscriptionService = inject(SubscriptionService);
  const router = inject(Router);
  const toSubscription = () =>
    router.createUrlTree(['/seller/subscription'], { queryParams: { redirect: state.url } });

  if (!authService.hasSession()) {
    return true; // authGuard gère la redirection login
  }

  const checkVendeurSubscription = () => {
    if (authService.user()?.role !== 'vendeur') {
      return of(true); // Pas vendeur -> autoriser (client)
    }
    return subscriptionService.getMySubscription('seller').pipe(
      map((sub) => (sub.status === 'active' ? true : toSubscription())),
      catchError(() => of(toSubscription()))
    );
  };

  if (authService.user()) {
    return checkVendeurSubscription();
  }

  return authService.fetchMe().pipe(
    switchMap(() => checkVendeurSubscription()),
    catchError(() => of(true))
  );
};
