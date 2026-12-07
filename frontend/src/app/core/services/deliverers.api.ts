import { inject, Injectable } from '@angular/core';
import { apiParams } from '../http/api-params';
import { ApiService } from '../http/api.service';
import type { Deliverer, DelivererRequest, DelivererStatus, DelivererSummary, DelivererPerformance, Order, OrderStatus, Page, PageQuery } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class DeliverersApi {
  private readonly api = inject(ApiService);

  list(query: PageQuery & { statut?: DelivererStatus; recherche?: string; zone?: string; vehicule?: string } = {}) {
    return this.api.get<Page<Deliverer>>('/deliverers', apiParams({ ...query }));
  }

  summary() {
    return this.api.get<DelivererSummary>('/deliverers/summary');
  }

  performance(id: number) {
    return this.api.get<DelivererPerformance>(`/deliverers/${id}/performance`);
  }

  orders(id: number, query: PageQuery & { active: boolean; status?: OrderStatus; from?: string; to?: string }) {
    return this.api.get<Page<Order>>(`/deliverers/${id}/orders`, apiParams({ ...query }));
  }

  available() {
    return this.api.get<Deliverer[]>('/deliverers/available');
  }

  get(id: number) {
    return this.api.get<Deliverer>(`/deliverers/${id}`);
  }

  create(body: DelivererRequest) {
    return this.api.post<Deliverer>('/deliverers', body);
  }

  update(id: number, body: DelivererRequest) {
    return this.api.put<Deliverer>(`/deliverers/${id}`, body);
  }

  delete(id: number) {
    return this.api.delete(`/deliverers/${id}`);
  }
}
