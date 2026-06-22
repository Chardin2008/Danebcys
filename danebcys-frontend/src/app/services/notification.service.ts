import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';

export interface Notification {
  id: string;
  userId: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = API_BASE_URL;

  list(page = 1, limit = 20): Observable<{ notifications: Notification[]; pagination: { page: number; limit: number; total: number; pages: number } }> {
    const params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    return this.http.get<{ notifications: Notification[]; pagination: { page: number; limit: number; total: number; pages: number } }>(`${this.apiBase}/notifications`, { params });
  }

  getUnreadCount(): Observable<number> {
    return this.http
      .get<{ unreadCount?: number }>(`${this.apiBase}/notifications/unread/count`)
      .pipe(map((r) => r.unreadCount ?? 0));
  }

  markRead(id: string): Observable<unknown> {
    return this.http.put(`${this.apiBase}/notifications/${id}/read`, {});
  }

  markAllRead(): Observable<unknown> {
    return this.http.put(`${this.apiBase}/notifications/read-all`, {});
  }
}
