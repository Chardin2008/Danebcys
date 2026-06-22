import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { SKIP_AUTH, SKIP_REFRESH } from '../core/http-context.tokens';
import { AuthService } from '../services/auth.service';

/** Ajoute le Bearer et tente un refresh sur 401. Même comportement pour tous les rôles. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const skipAuth = request.context.get(SKIP_AUTH);
  const skipRefresh = request.context.get(SKIP_REFRESH);

  const authRequest =
    !skipAuth && authService.accessToken()
      ? request.clone({
          setHeaders: {
            Authorization: `Bearer ${authService.accessToken()}`
          }
        })
      : request;

  return next(authRequest).pipe(
    catchError((error: HttpErrorResponse) => {
      if (skipRefresh || error.status !== 401) {
        return throwError(() => error);
      }

      return authService.refreshAccessToken().pipe(
        switchMap((newToken) => {
          if (!newToken) {
            return throwError(() => error);
          }

          return next(
            request.clone({
              setHeaders: {
                Authorization: `Bearer ${newToken}`
              }
            })
          );
        }),
        catchError(() => throwError(() => error))
      );
    })
  );
};
