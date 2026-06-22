import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, catchError, of } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * Autorise l'accès aux admins et à l'assistance
 * (ex: page Gestion utilisateurs pour envoyer des messages).
 */
export const adminOrAssistanceGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const redirect = () => router.createUrlTree(['/login-client'], { queryParams: { redirect: state.url } });

  if (!authService.hasSession()) {
    return redirect();
  }
  const allow = (role: string | undefined) => role === 'admin' || role === 'assistance';
  if (authService.user()) {
    return authService.isAuthenticated() && allow(authService.user()?.role) ? true : redirect();
  }
  return authService.fetchMe().pipe(
    map(() => (authService.isAuthenticated() && allow(authService.user()?.role) ? true : redirect())),
    catchError(() => of(redirect()))
  );
};
