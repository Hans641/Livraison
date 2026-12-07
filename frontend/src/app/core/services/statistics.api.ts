import { inject, Injectable } from '@angular/core';
import { apiParams } from '../http/api-params';
import { ApiService } from '../http/api.service';
import type { Statistics } from '../models/api.models';

interface StatisticsQuery {
  debut?: string;
  fin?: string;
  livreurId?: number;
  zone?: string;
}

@Injectable({ providedIn: 'root' })
export class StatisticsApi {
  private readonly api = inject(ApiService);

  deliveries(query: StatisticsQuery = {}) {
    return this.api.get<Statistics>('/statistics/deliveries', apiParams({ ...query }));
  }

  revenue(query: StatisticsQuery = {}) {
    return this.api.get<Statistics>('/statistics/revenue', apiParams({ ...query }));
  }
}
