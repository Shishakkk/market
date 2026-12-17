import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminProduct,
  AdminUser,
  Category,
  DeliveryMapResponse,
  LogsResponse,
  Order,
  Product,
  Session,
  StaffUser,
  StatsResponse,
  WarehousesResponse
} from './models';

type Params = Record<string, string | number | boolean | undefined | null>;

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api';

  private params(values?: Params): HttpParams {
    let params = new HttpParams();
    if (!values) return params;
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }

  get<T>(path: string, values?: Params): Observable<T> {
    return this.http.get<T>(`${this.base}${path}`, { params: this.params(values) });
  }

  post<T>(path: string, body: unknown = {}): Observable<T> {
    return this.http.post<T>(`${this.base}${path}`, body);
  }

  patch<T>(path: string, body: unknown = {}): Observable<T> {
    return this.http.patch<T>(`${this.base}${path}`, body);
  }

  put<T>(path: string, body: unknown = {}): Observable<T> {
    return this.http.put<T>(`${this.base}${path}`, body);
  }

  delete<T>(path: string): Observable<T> {
    return this.http.delete<T>(`${this.base}${path}`);
  }

  login(email: string, password: string): Observable<Session> {
    return this.post<Session>('/auth/login', { email, password });
  }

  me(): Observable<{ user: StaffUser }> {
    return this.get<{ user: StaffUser }>('/auth/me');
  }

  logout(): Observable<void> {
    return this.post<void>('/auth/logout');
  }

  stats(): Observable<StatsResponse> {
    return this.get<StatsResponse>('/admin/stats');
  }

  adminProducts(): Observable<{ items: AdminProduct[]; categories: Category[] }> {
    return this.get<{ items: AdminProduct[]; categories: Category[] }>('/admin/products');
  }

  createProduct(payload: Partial<Product>): Observable<{ product: Product }> {
    return this.post<{ product: Product }>('/admin/products', payload);
  }

  updateProduct(id: string, payload: Partial<Product>): Observable<{ product: Product }> {
    return this.put<{ product: Product }>(`/admin/products/${id}`, payload);
  }

  deleteProduct(id: string): Observable<{ ok: boolean }> {
    return this.delete<{ ok: boolean }>(`/admin/products/${id}`);
  }

  orders(): Observable<{ items: Order[] }> {
    return this.get<{ items: Order[] }>('/orders', { all: 1 });
  }

  updateOrderStatus(id: string, status: string): Observable<{ order: Order }> {
    return this.patch<{ order: Order }>(`/orders/${id}/status`, { status });
  }

  users(): Observable<{ items: AdminUser[]; roles: { id: string; label: string }[] }> {
    return this.get<{ items: AdminUser[]; roles: { id: string; label: string }[] }>(
      '/admin/users'
    );
  }

  changeRole(id: string, role: string): Observable<{ user: StaffUser }> {
    return this.patch<{ user: StaffUser }>(`/admin/users/${id}/role`, { role });
  }

  logs(values?: Params): Observable<LogsResponse> {
    return this.get<LogsResponse>('/admin/logs', values);
  }

  warehouses(): Observable<WarehousesResponse> {
    return this.get<WarehousesResponse>('/admin/warehouses');
  }

  updateWarehouseStock(
    warehouseId: string,
    productId: string,
    qty: number
  ): Observable<{ stock: { warehouseId: string; productId: string; qty: number } }> {
    return this.patch<{ stock: { warehouseId: string; productId: string; qty: number } }>(
      `/admin/warehouses/${warehouseId}/stocks/${productId}`,
      { qty }
    );
  }

  deliveryMap(): Observable<DeliveryMapResponse> {
    return this.get<DeliveryMapResponse>('/admin/delivery/map');
  }

  health(): Observable<{ ok: boolean; time: string }> {
    return this.get<{ ok: boolean; time: string }>('/health');
  }
}
