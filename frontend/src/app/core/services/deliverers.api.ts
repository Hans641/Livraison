import { inject, Injectable } from '@angular/core';
import { apiParams } from '../http/api-params';
import { ApiService } from '../http/api.service';
import type { Deliverer, DelivererRequest, DelivererStatus, Page, PageQuery } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class DeliverersApi {
  private readonly api = inject(ApiService);

  list(query: PageQuery & { statut?: DelivererStatus } = {}) {
    return this.api.get<Page<Deliverer>>('/deliverers', apiParams({ ...query }));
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
