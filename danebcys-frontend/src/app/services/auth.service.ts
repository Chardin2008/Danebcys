import { HttpClient, HttpContext, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, firstValueFrom, map, of, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';
import { SKIP_AUTH, SKIP_REFRESH } from '../core/http-context.tokens';
import { AuthPayload, AuthUser, PowChallenge } from '../core/models';

const ACCESS_TOKEN_KEY = 'danebcys-access-token';
const REFRESH_TOKEN_KEY = 'danebcys-refresh-token';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly apiBase = API_BASE_URL;
  private refreshInFlight$: Observable<string | null> | null = null;

  readonly accessToken = signal<string | null>(this.readStorage(ACCESS_TOKEN_KEY));
  readonly refreshToken = signal<string | null>(this.readStorage(REFRESH_TOKEN_KEY));
  readonly user = signal<AuthUser | null>(null);
  readonly hasSession = computed(() => !!this.accessToken());
  readonly isAuthenticated = computed(() =>
    !!this.accessToken() && this.user()?.emailVerified === true
  );

  constructor() {
    // La restauration de session est faite dans APP_INITIALIZER (restoreSession)
    // pour garantir un seul point de restauration avant la première navigation.
  }

  /**
   * Re-synchronise les tokens depuis le localStorage (utile au chargement de l'app).
   */
  syncTokensFromStorage(): void {
    const access = this.readStorage(ACCESS_TOKEN_KEY);
    const refresh = this.readStorage(REFRESH_TOKEN_KEY);
    this.accessToken.set(access);
    this.refreshToken.set(refresh);
  }

  /**
   * Restaure la session au démarrage (rafraîchissement de page ou retour sur l'app).
   * Même flux pour tous les rôles (user, admin, vendeur, assistance) : tokens en localStorage,
   * re-sync au boot, fetchMe pour recharger l'utilisateur ; si access expiré, l'interceptor
   * fait refresh puis retry. Ne vide la session que si l'auth échoue (401), pas sur erreur réseau.
   */
  restoreSession(): Promise<void> {
    this.syncTokensFromStorage();
    if (!this.accessToken() && !this.refreshToken()) {
      return Promise.resolve();
    }
    // Access expiré ? L'interceptor fera refresh + retry sur le premier fetchMe (tous rôles).
    return firstValueFrom(
      this.fetchMe().pipe(
        map((user) => {
          if (!user) this.clearSession();
        }),
        catchError((err: HttpErrorResponse) => {
          if (err?.status === 401) this.clearSession();
          return of(undefined);
        })
      )
    ).then(() => undefined);
  }

  login(email: string, password: string): Observable<AuthPayload> {
    return this.withPowHeaders().pipe(
      switchMap((headers) =>
        this.http.post<AuthPayload>(
          `${this.apiBase}/auth/login`,
          { email, password },
          {
            headers,
            context: new HttpContext().set(SKIP_AUTH, true).set(SKIP_REFRESH, true)
          }
        )
      ),
      tap((payload) => this.applyAuthPayload(payload))
    );
  }

  signup(payload: { email: string; password: string; username: string; firstName?: string; lastName?: string; role?: 'user' | 'vendeur' }): Observable<AuthPayload> {
    return this.withPowHeaders().pipe(
      switchMap((headers) =>
        this.http.post<AuthPayload>(
          `${this.apiBase}/auth/signup`,
          payload,
          {
            headers,
            context: new HttpContext().set(SKIP_AUTH, true).set(SKIP_REFRESH, true)
          }
        )
      ),
      tap((response) => this.applyAuthPayload(response))
    );
  }

  verifyEmail(code: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiBase}/auth/verify-email`, { code }).pipe(
      tap(() => {
        this.fetchMe().subscribe();
      })
    );
  }

  resendEmailVerificationCode(): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiBase}/auth/resend-email-code`, {});
  }

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.withPowHeaders().pipe(
      switchMap((headers) =>
        this.http.post<{ message: string }>(
          `${this.apiBase}/auth/forgot-password`,
          { email },
          {
            headers,
            context: new HttpContext().set(SKIP_AUTH, true).set(SKIP_REFRESH, true)
          }
        )
      )
    );
  }

  resetPassword(email: string, code: string, newPassword: string): Observable<{ message: string }> {
    return this.withPowHeaders().pipe(
      switchMap((headers) =>
        this.http.post<{ message: string }>(
          `${this.apiBase}/auth/reset-password`,
          { email, code, newPassword },
          {
            headers,
            context: new HttpContext().set(SKIP_AUTH, true).set(SKIP_REFRESH, true)
          }
        )
      )
    );
  }

  changePassword(currentPassword: string, newPassword: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.apiBase}/auth/me/password`, {
      currentPassword,
      newPassword
    });
  }

  revokeOtherSessions(): Observable<{ message: string }> {
    const refreshToken = this.refreshToken();
    if (!refreshToken) {
      return throwError(() => new Error('Aucune session active'));
    }
    return this.http.post<{ message: string }>(`${this.apiBase}/auth/me/revoke-sessions`, {
      refreshToken
    });
  }

  fetchMe(): Observable<AuthUser | null> {
    return this.http.get<{ user: AuthUser }>(`${this.apiBase}/auth/me`).pipe(
      map((response) => response.user),
      tap((user) => this.user.set(user)),
      catchError(() => {
        this.user.set(null);
        return of(null);
      })
    );
  }

  refreshAccessToken(): Observable<string | null> {
    const refreshToken = this.refreshToken();
    if (!refreshToken) {
      return of(null);
    }

    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    this.refreshInFlight$ = this.http
      .post<{ accessToken: string; refreshToken: string }>(
        `${this.apiBase}/auth/refresh`,
        { refreshToken },
        {
          context: new HttpContext().set(SKIP_AUTH, true).set(SKIP_REFRESH, true)
        }
      )
      .pipe(
        map((response) => {
          this.accessToken.set(response.accessToken);
          this.refreshToken.set(response.refreshToken);
          this.writeStorage(ACCESS_TOKEN_KEY, response.accessToken);
          this.writeStorage(REFRESH_TOKEN_KEY, response.refreshToken);
          return response.accessToken;
        }),
        catchError(() => {
          this.clearSession();
          return of(null);
        }),
        tap(() => {
          this.refreshInFlight$ = null;
        }),
        shareReplay(1)
      );

    return this.refreshInFlight$;
  }

  logout(): void {
    this.clearSession();
    this.router.navigate(['/']);
  }

  /** Vide la session sans rediriger (ex: après un login avec un mauvais type de page). */
  clearSessionOnly(): void {
    this.clearSession();
  }

  getDisplayName(): string {
    const u = this.user();
    if (!u) return 'Utilisateur';
    if (u.username) return u.username;
    if (u.firstName && u.lastName) return `${u.firstName} ${u.lastName}`.trim();
    if (u.firstName) return u.firstName;
    if (u.lastName) return u.lastName;
    return u.email || 'Utilisateur';
  }

  private applyAuthPayload(payload: AuthPayload): void {
    this.accessToken.set(payload.accessToken);
    this.refreshToken.set(payload.refreshToken);
    this.user.set(payload.user);
    this.writeStorage(ACCESS_TOKEN_KEY, payload.accessToken);
    this.writeStorage(REFRESH_TOKEN_KEY, payload.refreshToken);
  }

  private clearSession(): void {
    this.accessToken.set(null);
    this.refreshToken.set(null);
    this.user.set(null);
    this.deleteStorage(ACCESS_TOKEN_KEY);
    this.deleteStorage(REFRESH_TOKEN_KEY);
  }

  private withPowHeaders(): Observable<HttpHeaders> {
    return this.http
      .get<PowChallenge>(`${this.apiBase}/auth/pow-challenge`, {
        context: new HttpContext().set(SKIP_AUTH, true).set(SKIP_REFRESH, true)
      })
      .pipe(
        switchMap(async (challenge) => {
          const nonce = await this.solvePow(challenge.challenge, challenge.difficulty);
          return new HttpHeaders({
            'x-pow-challenge': challenge.challenge,
            'x-pow-signature': challenge.signature,
            'x-pow-nonce': nonce
          });
        })
      );
  }

  private async solvePow(challenge: string, difficulty: number): Promise<string> {
    const prefix = '0'.repeat(difficulty);
    let nonce = 0;

    while (true) {
      const value = `${challenge}${nonce}`;
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
      const hash = this.toHex(digest);
      if (hash.startsWith(prefix)) {
        return String(nonce);
      }
      nonce++;
      if (nonce % 500 === 0) {
        await Promise.resolve();
      }
    }
  }

  private toHex(buffer: ArrayBuffer): string {
    return Array.from(new Uint8Array(buffer))
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('');
  }

  private readStorage(key: string): string | null {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(key);
  }

  private writeStorage(key: string, value: string): void {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, value);
  }

  private deleteStorage(key: string): void {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(key);
  }
}
