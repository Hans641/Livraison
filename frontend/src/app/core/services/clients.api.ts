import { inject, Injectable } from '@angular/core';
import { apiParams } from '../http/api-params';
import { ApiService } from '../http/api.service';
import type { Client, ClientRequest, Page, PageQuery } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class ClientsApi {
  private readonly api = inject(ApiService);

  list(query: PageQuery & { recherche?: string } = {}) {
    return this.api.get<Page<Client>>('/clients', apiParams({ ...query }));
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
