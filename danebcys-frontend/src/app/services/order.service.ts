import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';

export interface CardDetails {
  cardNumber: string;
  expiryMonth: string;
  expiryYear: string;
  cvv: string;
  holderName: string;
}

export interface PendingPayment {
  orderId: string;
  userId: string;
  userEmail: string;
  totalAmount: number;
  createdAt: string;
  status: string;
}

export interface SellerOrderItem {
  id?: string;
  product_id: string;
  product_title?: string;
  quantity: number;
  price_at_add?: string;
  price_at_purchase?: string;
}

export interface SellerOrder {
  id: string;
  user_id?: string;
  user_email?: string;
  total_amount?: number;
  status?: string;
  payment_status?: string;
  created_at?: string;
  items: SellerOrderItem[];
}

export interface SellerOrdersResponse {
  orders: SellerOrder[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = `${API_BASE_URL}/orders`;

  submitPayment(orderId: string, card: CardDetails): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiBase}/${orderId}/pay`, {
      cardNumber: card.cardNumber.replace(/\s/g, ''),
      expiryMonth: card.expiryMonth,
      expiryYear: card.expiryYear,
      cvv: card.cvv,
      holderName: card.holderName
    });
  }

  getAdminOrders(status?: string): Observable<{ orders: Array<{ id: string; user_email?: string; total_amount: number; status: string; created_at: string }> }> {
    return this.http.get<{ orders: Array<{ id: string; user_email?: string; total_amount: number; status: string; created_at: string }> }>(
      `${this.apiBase}/admin/orders`,
      { params: status ? { status } : {} }
    );
  }

  markDelivered(orderId: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.apiBase}/${orderId}/delivered`, {});
  }

  getPendingPayments(): Observable<{ payments: PendingPayment[] }> {
    return this.http.get<{ payments: PendingPayment[] }>(`${this.apiBase}/admin/pending-payments`);
  }

  approvePayment(orderId: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.apiBase}/${orderId}/payment/approve`, {});
  }

  rejectPayment(orderId: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.apiBase}/${orderId}/payment/reject`, {});
  }

  getInvoice(orderId: string): Observable<{
    invoiceNumber: string;
    totalAmount: number;
    qrDataUrl: string;
    createdAt: string;
    items?: Array<{ title: string; price: number; quantity: number; subtotal: number }>;
  }> {
    return this.http.get<{
      invoiceNumber: string;
      totalAmount: number;
      qrDataUrl: string;
      createdAt: string;
      items?: Array<{ title: string; price: number; quantity: number; subtotal: number }>;
    }>(`${this.apiBase}/${orderId}/invoice`);
  }

  completeSellerOrder(orderId: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.apiBase}/${orderId}/seller/complete`, {});
  }

  listOrders(): Observable<{ orders: Array<{ id: string; total_amount: number; status: string; payment_status?: string; created_at: string; return_status?: string | null }> }> {
    return this.http.get<{ orders: Array<{ id: string; total_amount: number; status: string; payment_status?: string; created_at: string; return_status?: string | null }> }>(
      this.apiBase
    );
  }

  getOrder(orderId: string): Observable<{
    id: string;
    status: string;
    payment_status?: string;
    total_amount: number;
    created_at: string;
    return_status?: string | null;
    items: Array<{ productId: string; title: string; quantity: number; price: number; subtotal: number }>;
  }> {
    return this.http.get<{
      id: string;
      status: string;
      payment_status?: string;
      total_amount: number;
      created_at: string;
      return_status?: string | null;
      items: Array<{ productId: string; title: string; quantity: number; price: number; subtotal: number }>;
    }>(`${this.apiBase}/${orderId}`);
  }

  listSellerOrders(filters?: { status?: string; page?: number; limit?: number }): Observable<SellerOrdersResponse> {
    let params = new HttpParams();
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.page) params = params.set('page', filters.page.toString());
    if (filters?.limit) params = params.set('limit', filters.limit.toString());
    return this.http.get<SellerOrdersResponse>(`${this.apiBase}/seller`, { params });
  }

  requestReturn(orderId: string, body: { reason: string; postalCode?: string }): Observable<{ refundAmount: number; relayAddress: string }> {
    return this.http.post<{ refundAmount: number; relayAddress: string }>(`${this.apiBase}/${orderId}/return`, body);
  }

  getReturnRequest(orderId: string): Observable<{
    id: string;
    orderId: string;
    reason: string;
    refundAmount: number;
    status: string;
    relayAddress: string;
    createdAt: string;
    depositedAt?: string;
    adminValidatedAt?: string;
  }> {
    return this.http.get<{
      id: string;
      orderId: string;
      reason: string;
      refundAmount: number;
      status: string;
      relayAddress: string;
      createdAt: string;
      depositedAt?: string;
      adminValidatedAt?: string;
    }>(`${this.apiBase}/${orderId}/return`);
  }

  markReturnDeposited(orderId: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.apiBase}/${orderId}/return/deposited`, {});
  }

  getAdminReturns(): Observable<{
    returns: Array<{
      id: string;
      orderId: string;
      userId: string;
      userEmail?: string;
      reason: string;
      refundAmount: number;
      status: string;
      relayAddress: string;
      createdAt: string;
      depositedAt?: string;
    }>;
  }> {
    return this.http.get<{
      returns: Array<{
        id: string;
        orderId: string;
        userId: string;
        userEmail?: string;
        reason: string;
        refundAmount: number;
        status: string;
        relayAddress: string;
        createdAt: string;
        depositedAt?: string;
      }>;
    }>(`${this.apiBase}/admin/returns`);
  }

  approveReturn(orderId: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.apiBase}/${orderId}/return/approve`, {});
  }

  rejectReturn(orderId: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.apiBase}/${orderId}/return/reject`, {});
  }
}
