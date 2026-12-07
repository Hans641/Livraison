import { inject, Injectable } from '@angular/core';
import { apiParams } from '../http/api-params';
import { ApiService } from '../http/api.service';
import type { Client, ClientRequest, ClientSearch, ClientSummary, ClientMetrics, Order, OrderStatus, Page, PageQuery } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class ClientsApi {
  private readonly api = inject(ApiService);

  list(query: PageQuery & { recherche?: string } = {}) {
    return this.api.get<Page<Client>>('/clients', apiParams({ ...query }));
  }

  search(criteria: ClientSearch, page: PageQuery = {}) {
    return this.api.post<Page<Client>>('/clients/search', criteria, apiParams({ ...page }));
  }

  summary() { return this.api.get<ClientSummary>('/clients/summary'); }

  metrics(id: number) { return this.api.get<ClientMetrics>(`/clients/${id}/metrics`); }

  orders(id: number, query: PageQuery & { status?: OrderStatus; from?: string; to?: string }) {
    return this.api.get<Page<Order>>(`/clients/${id}/orders`, apiParams({ ...query }));
  }

  get(id: number) {
    return this.api.get<Client>(`/clients/${id}`);
  }

  create(body: ClientRequest) {
    return this.api.post<Client>('/clients', body);
  }

  update(id: number, body: ClientRequest) {
    return this.api.put<Client>(`/clients/${id}`, body);
  }

  delete(id: number) {
    return this.api.delete(`/clients/${id}`);
  }
}
