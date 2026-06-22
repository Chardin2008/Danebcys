import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';

export interface Message {
  messageId: string;
  ad_id: string;
  thread_code: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

export interface InboxThread {
  thread_code: string;
  ad_id: string;
  /** Titre de l'annonce (rempli par le backend pour les conversations produit). */
  ad_title?: string | null;
  /** Pour les threads support (ad_id === 'admin'), nom de l'autre participant (staff). */
  other_participant_name?: string | null;
  other_participant_id?: string | null;
  last_message: Message;
  total_messages: number;
  unread_count: number;
}

@Injectable({
  providedIn: 'root'
})
export class MessagingService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = API_BASE_URL;

  getInbox(page = 1, limit = 20): Observable<{ threads: InboxThread[]; pagination: { page: number; limit: number; total: number; pages: number } }> {
    const params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    return this.http.get<{ threads: InboxThread[]; pagination: { page: number; limit: number; total: number; pages: number } }>(`${this.apiBase}/messages/inbox`, { params });
  }

  getMessagesByAd(adId: string): Observable<{ messages: Message[]; thread_code: string | null }> {
    return this.http.get<{ messages: Message[]; thread_code: string | null }>(`${this.apiBase}/messages/${adId}`);
  }

  sendMessage(adId: string, content: string): Observable<{ message: Message }> {
    return this.http.post<{ message: Message }>(`${this.apiBase}/messages/${adId}`, { content });
  }

  getThread(threadCode: string): Observable<{ messages: Message[]; thread_code: string }> {
    return this.http.get<{ messages: Message[]; thread_code: string }>(`${this.apiBase}/messages/thread/${threadCode}`);
  }

  sendMessageInThread(threadCode: string, content: string): Observable<{ message: Message }> {
    return this.http.post<{ message: Message }>(`${this.apiBase}/messages/thread/${threadCode}/send`, { content });
  }

  adminStartConversation(userId: string, content?: string): Observable<{ thread_code: string; ad_id: string; message?: Message }> {
    const body = content ? { content } : {};
    return this.http.post<{ thread_code: string; ad_id: string; message?: Message }>(`${this.apiBase}/messages/admin/start/${userId}`, body);
  }

  adminSendMessage(userId: string, content: string): Observable<{ message: Message }> {
    return this.http.post<{ message: Message }>(`${this.apiBase}/messages/admin/send/${userId}`, { content });
  }

  /** Diffusion : envoi du même message à plusieurs utilisateurs (admin / assistance). */
  adminBroadcast(userIds: string[], content: string): Observable<{ sent: number; total: number; results: Array<{ userId: string; message?: Message; error?: string }> }> {
    return this.http.post<{ sent: number; total: number; results: Array<{ userId: string; message?: Message; error?: string }> }>(
      `${this.apiBase}/messages/admin/broadcast`,
      { userIds, content }
    );
  }
}
