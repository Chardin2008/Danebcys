import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, catchError, of } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const redirect = () => router.createUrlTree(['/login-client'], { queryParams: { redirect: state.url } });

  if (!authService.hasSession()) {
    return redirect();
  }
  if (authService.user()) {
    return authService.isAuthenticated() ? true : redirect();
  }
  // Token présent mais user pas encore chargé (ex: après refresh) — attendre fetchMe
  return authService.fetchMe().pipe(
    map(() => (authService.isAuthenticated() ? true : redirect())),
    catchError(() => of(redirect()))
  );
};
