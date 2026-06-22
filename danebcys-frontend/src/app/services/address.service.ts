import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../core/api.constants';

export interface Address {
  id: string;
  label?: string;
  street: string;
  city: string;
  zipCode: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

@Injectable({
  providedIn: 'root'
})
export class AddressService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = API_BASE_URL;

  list(): Observable<{ addresses: Address[] }> {
    return this.http.get<{ addresses: Address[] }>(`${this.apiBase}/users/me/addresses`);
  }

  create(data: { street: string; city: string; zipCode: string; country: string; label?: string; isDefault?: boolean }): Observable<{ address: Address }> {
    return this.http.post<{ address: Address }>(`${this.apiBase}/users/me/addresses`, data);
  }

  update(id: string, data: Partial<Address>): Observable<{ address: Address }> {
    return this.http.put<{ address: Address }>(`${this.apiBase}/users/me/addresses/${id}`, data);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiBase}/users/me/addresses/${id}`);
  }

  setDefault(id: string): Observable<{ address: Address }> {
    return this.http.put<{ address: Address }>(`${this.apiBase}/users/me/addresses/${id}/default`, {});
  }
}
