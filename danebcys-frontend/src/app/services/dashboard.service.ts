import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';

export interface DashboardOrder {
  id: string;
  total_amount: number;
  status: string;
  created_at: string;
}

export interface DashboardPendingPayment {
  orderId: string;
  userId: string;
  userEmail: string;
  totalAmount: number;
  createdAt: string;
  status: string;
}

export interface DashboardTicket {
  ticket_id: string;
  user_id: string;
  subject: string;
  status: string;
  updated_at: string;
}

export interface AdminUser {
  id: string;
  username: string;
  email: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  emailVerified: boolean;
  phoneVerified?: boolean;
  role: string;
  premiumLevel?: string;
  country?: string;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface AdminRole {
  id: string;
  name: string;
  description?: string;
}

@Injectable({
  providedIn: 'root'
})
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = API_BASE_URL;

  getUsersTotal(role?: string, deleted = 'false'): Observable<number> {
    let params = new HttpParams().set('page', '1').set('limit', '1').set('deleted', deleted);
    if (role) {
      params = params.set('role', role);
    }
    return this.http
      .get<{ pagination?: { total?: number } }>(`${this.apiBase}/users/admin/users`, { params })
      .pipe(map((response) => Number(response.pagination?.total ?? 0)));
  }

  listUsers(params: { page?: number; limit?: number; search?: string; role?: string; deleted?: string }): Observable<{ users: AdminUser[]; pagination: { page: number; limit: number; total: number; pages: number } }> {
    let httpParams = new HttpParams();
    if (params.page) httpParams = httpParams.set('page', String(params.page));
    if (params.limit) httpParams = httpParams.set('limit', String(params.limit));
    if (params.search) httpParams = httpParams.set('search', params.search);
    if (params.role) httpParams = httpParams.set('role', params.role);
    if (params.deleted) httpParams = httpParams.set('deleted', params.deleted);
    return this.http.get<{ users: AdminUser[]; pagination: { page: number; limit: number; total: number; pages: number } }>(`${this.apiBase}/users/admin/users`, { params: httpParams });
  }

  getRoles(): Observable<AdminRole[]> {
    return this.http.get<{ roles: AdminRole[] }>(`${this.apiBase}/users/admin/roles`).pipe(map((r) => r.roles ?? []));
  }

  updateUserRole(userId: string, roleId: string): Observable<{ user: AdminUser }> {
    return this.http.put<{ user: AdminUser }>(`${this.apiBase}/users/admin/users/${userId}/role`, { roleId });
  }

  deleteUser(userId: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiBase}/users/admin/users/${userId}`);
  }

  restoreUser(userId: string): Observable<{ message: string; user: AdminUser }> {
    return this.http.put<{ message: string; user: AdminUser }>(`${this.apiBase}/users/admin/users/${userId}/restore`, {});
  }

  getPendingPayments(): Observable<DashboardPendingPayment[]> {
    return this.http
      .get<{ payments: DashboardPendingPayment[] }>(`${this.apiBase}/orders/admin/pending-payments`)
      .pipe(map((response) => response.payments ?? []));
  }

  getAdminTickets(page = 1, limit = 20, status?: string): Observable<{ tickets: DashboardTicket[]; pagination?: { total: number } }> {
    let params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    if (status) params = params.set('status', status);
    return this.http.get<{ tickets: DashboardTicket[]; pagination?: { total: number } }>(`${this.apiBase}/assistance/admin/tickets`, { params }).pipe(
      map((r) => ({ tickets: r.tickets ?? [], pagination: r.pagination }))
    );
  }

  updateTicketStatus(ticketId: string, status: string): Observable<unknown> {
    return this.http.put(`${this.apiBase}/assistance/admin/tickets/${ticketId}/status`, { status });
  }

  getAdminLogs(page = 1, limit = 20): Observable<{ logs: Array<{ _id: string; action?: string; details?: string; timestamp: string }>; pagination?: { total: number } }> {
    const params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    return this.http.get<{ logs: Array<{ _id: string; action?: string; details?: string; timestamp: string }>; pagination?: { total: number } }>(`${this.apiBase}/assistance/admin/logs`, { params });
  }

  getMyOrders(): Observable<DashboardOrder[]> {
    return this.http
      .get<{ orders: DashboardOrder[] }>(`${this.apiBase}/orders`)
      .pipe(map((response) => response.orders ?? []));
  }

  getFavoritesCount(): Observable<number> {
    return this.http
      .get<{ count?: number }>(`${this.apiBase}/users/me/favorites/count`)
      .pipe(map((response) => Number(response.count ?? 0)));
  }

  getUnreadNotificationsCount(): Observable<number> {
    return this.http
      .get<{ unreadCount?: number; count?: number }>(`${this.apiBase}/users/me/notifications/unread`)
      .pipe(map((response) => Number(response.unreadCount ?? response.count ?? 0)));
  }

  getUnreadMessagesCount(): Observable<number> {
    return this.http
      .get<{ unread_count?: number; unreadCount?: number }>(`${this.apiBase}/messages/unread/count`)
      .pipe(map((response) => Number(response.unread_count ?? response.unreadCount ?? 0)));
  }
}
