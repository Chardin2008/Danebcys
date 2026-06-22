import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';

export interface ChatButton {
  id: string;
  label: string;
  type: string;
}

export interface ChatStartResponse {
  message: string;
  buttons: ChatButton[];
}

export interface ChatResponse {
  source: string;
  message: string;
  buttons?: ChatButton[];
  suggestion?: string;
  askSatisfaction?: boolean;
}

export interface Ticket {
  ticket_id: string;
  subject: string;
  status: string;
  created_at: string;
}

@Injectable({
  providedIn: 'root'
})
export class AssistanceService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = API_BASE_URL;

  getChatStart(): Observable<ChatStartResponse> {
    return this.http.get<ChatStartResponse>(`${this.apiBase}/assistance/chat/start`);
  }

  chat(body: { step?: string; categoryId?: string; topicId?: string; satisfied?: boolean }): Observable<ChatResponse> {
    return this.http.post<ChatResponse>(`${this.apiBase}/assistance/chat`, body);
  }

  createTicket(subject: string, message: string): Observable<{ ticket: Ticket }> {
    return this.http.post<{ ticket: Ticket }>(`${this.apiBase}/assistance/tickets`, { subject, message });
  }
}
