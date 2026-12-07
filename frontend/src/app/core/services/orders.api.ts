import { inject, Injectable } from '@angular/core';
import { apiParams } from '../http/api-params';
import { ApiService } from '../http/api.service';
import type {
  CreateOrderRequest, DeliveryProof, DeliveryProofRequest, Incident, IncidentRequest,
  Order, OrderEstimateRequest, OrderListRequest, OrderSummary, Page, UpdateOrderRequest,
} from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly api = inject(ApiService);

  list(query: OrderListRequest = {}) {
    return this.api.get<Page<Order>>('/orders', apiParams({ ...query }));
  }

  summary() {
    return this.api.get<OrderSummary>('/orders/summary');
  }

  get(id: number) {
    return this.api.get<Order>(`/orders/${id}`);
  }

  estimate(body: OrderEstimateRequest) {
    return this.api.post<{ estimation: number }>('/orders/estimate', body);
  }

  create(body: CreateOrderRequest) {
    return this.api.post<Order>('/orders', body);
  }

  update(id: number, body: UpdateOrderRequest) {
    return this.api.put<Order>(`/orders/${id}`, body);
  }

  assign(id: number, livreurId?: number) {
    return this.api.post<Order>(`/orders/${id}/assign`, livreurId === undefined ? null : { livreurId });
  }

  pickup(id: number) {
    return this.api.post<Order>(`/orders/${id}/pickup`, null);
  }

  start(id: number) {
    return this.api.post<Order>(`/orders/${id}/start`, null);
  }

  deliver(id: number, body: DeliveryProofRequest) {
    return this.api.post<DeliveryProof>(`/orders/${id}/deliver`, body);
  }

  cancel(id: number) {
    return this.api.post<Order>(`/orders/${id}/cancel`, null);
  }

  fail(id: number, motif?: string) {
    return this.api.post<Order>(`/orders/${id}/fail`, null, apiParams({ motif }));
  }

  returnOrder(id: number) {
    return this.api.post<Order>(`/orders/${id}/return`, null);
  }

  reportIncident(id: number, body: IncidentRequest) {
    return this.api.post<Incident>(`/orders/${id}/incidents`, body);
  }

  track(id: number) {
    return this.api.get<Order>(`/orders/${id}/tracking`);
  }

  delayed() {
    return this.api.get<Order[]>('/orders/delayed');
  }
}
