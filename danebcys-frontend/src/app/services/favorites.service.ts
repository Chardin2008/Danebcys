import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';

interface FavoriteItem {
  id?: string;
  adId: string;
  addedAt?: string;
}

interface FavoritesResponse {
  favorites?: FavoriteItem[];
  pagination?: { total: number };
}

@Injectable({
  providedIn: 'root'
})
export class FavoritesService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = API_BASE_URL;

  listFavoriteProductIds(): Observable<Set<string>> {
    return this.http
      .get<FavoritesResponse>(`${this.apiBase}/favorites`, {
        params: new HttpParams().set('page', '1').set('limit', '200')
      })
      .pipe(
        map((response) => {
          const favoriteIds = response.favorites?.map((f) => f.adId) ?? [];
          return new Set(favoriteIds);
        })
      );
  }

  listFavorites(): Observable<FavoriteItem[]> {
    return this.http
      .get<FavoritesResponse>(`${this.apiBase}/favorites`, {
        params: new HttpParams().set('page', '1').set('limit', '200')
      })
      .pipe(map((r) => r.favorites ?? []));
  }

  addFavorite(productId: string): Observable<unknown> {
    return this.http.post(`${this.apiBase}/favorites/${productId}`, {});
  }

  removeFavorite(productId: string): Observable<unknown> {
    return this.http.delete(`${this.apiBase}/favorites/${productId}`);
  }
}
