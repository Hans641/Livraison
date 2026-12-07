import { inject, Injectable } from '@angular/core';
import { apiParams } from '../http/api-params';
import { ApiService } from '../http/api.service';
import type { Incident, Page, PageQuery } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class IncidentsApi {
  private readonly api = inject(ApiService);

  list(query: PageQuery = {}) {
    return this.api.get<Page<Incident>>('/incidents', apiParams({ ...query }));
  }

  resolve(id: number, resolution: string) {
    return this.api.put<Incident>(`/incidents/${id}/resolve`, null, apiParams({ resolution }));
  }
}
