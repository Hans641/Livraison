import { inject, Injectable } from '@angular/core';
import { apiParams } from '../http/api-params';
import { ApiService } from '../http/api.service';
import type { Incident, IncidentSearch, IncidentSummary, Page, PageQuery } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class IncidentsApi {
  private readonly api = inject(ApiService);

  list(query: PageQuery = {}) {
    return this.api.get<Page<Incident>>('/incidents', apiParams({ ...query }));
  }

  search(criteria: IncidentSearch, page: PageQuery = {}) {
    return this.api.post<Page<Incident>>('/incidents/search', criteria, apiParams({ ...page }));
  }

  get(id: number) { return this.api.get<Incident>(`/incidents/${id}`); }

  summary() { return this.api.get<IncidentSummary>('/incidents/summary'); }

  resolve(id: number, resolution: string) {
    return this.api.put<Incident>(`/incidents/${id}/resolve`, { resolution });
  }
}
