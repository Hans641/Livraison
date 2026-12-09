import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { apiParams } from '../../core/http/api-params';
import { environment } from '../../../environments/environment';

import type { AnalyticsReport, Filters, HistoricalDistanceStats } from './analytics-data';

@Injectable({ providedIn: 'root' })
export class AnalyticsApi {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiBasePath + '/statistics/analytics';

  report(filters: Filters) { return this.http.get<AnalyticsReport>(this.url, { params: this.params(filters) }); }
  export(filters: Filters) { return this.http.get(this.url + '/export', { params: this.params(filters), responseType: 'blob' }); }

  historicalDistances({ period, zone, driver }: AnalyticsReport) {
    return this.http.get<HistoricalDistanceStats>(environment.apiBasePath + '/statistics/deliveries', {
      params: apiParams({ debut: period.from, fin: period.to, zone, livreurId: driver }),
    });
  }

  private params(filters: Filters) {
    const { from, to, refFrom, refTo, ...other } = filters;
    return apiParams({ ...other, from: filters.period === 'custom' ? from : null, to: filters.period === 'custom' ? to : null,
      refFrom: filters.compare === 'custom' ? refFrom : null, refTo: filters.compare === 'custom' ? refTo : null });
  }
}
