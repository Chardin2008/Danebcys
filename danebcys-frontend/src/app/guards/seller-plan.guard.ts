import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, catchError, of, switchMap } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { SubscriptionService } from '../services/subscription.service';

export const sellerPlanGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const subscriptionService = inject(SubscriptionService);
  const router = inject(Router);
  const redirect = () => router.createUrlTree(['/login-vendeur'], { queryParams: { redirect: state.url } });
  const toSubscription = () => router.createUrlTree(['/seller/subscription'], { queryParams: { redirect: state.url } });

  if (!authService.hasSession()) {
    return redirect();
  }
  if (authService.user()) {
    if (!authService.isAuthenticated()) return redirect();
    if (authService.user()?.role !== 'vendeur') return toSubscription();
    return subscriptionService.getMySubscription('seller').pipe(
      map((sub) => (sub.status === 'active' ? true : toSubscription())),
      catchError(() => of(toSubscription()))
    );
  }
  return authService.fetchMe().pipe(
    switchMap(() => {
      if (!authService.isAuthenticated()) return of(redirect());
      if (authService.user()?.role !== 'vendeur') return of(toSubscription());
      return subscriptionService.getMySubscription('seller').pipe(
        map((sub) => (sub.status === 'active' ? true : toSubscription())),
        catchError(() => of(toSubscription()))
      );
    }),
    catchError(() => of(redirect()))
  );
};
