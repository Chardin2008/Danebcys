import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, catchError, of } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const assistanceGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const redirect = () => router.createUrlTree(['/login-client'], { queryParams: { redirect: state.url } });

  if (!authService.hasSession()) {
    return redirect();
  }
  if (authService.user()) {
    return authService.isAuthenticated() && authService.user()?.role === 'assistance' ? true : redirect();
  }
  return authService.fetchMe().pipe(
    map(() => (authService.isAuthenticated() && authService.user()?.role === 'assistance' ? true : redirect())),
    catchError(() => of(redirect()))
  );
};
