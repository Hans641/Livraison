import { inject, Injectable } from '@angular/core';
import type { DelivererSummary, IncidentType, OrderStatus } from '../../core/models/api.models';
import { ApiService } from '../../core/http/api.service';
import { apiParams } from '../../core/http/api-params';
import type { StatTrend } from '../../shared/components/ui/stat-card/stat-card';

export const periods = [
  { id: 'today', label: 'Aujourd’hui' }, { id: 'week', label: '7 derniers jours' },
  { id: 'days30', label: '30 derniers jours' }, { id: 'month', label: 'Ce mois' },
  { id: 'lastMonth', label: 'Mois précédent' }, { id: 'custom', label: 'Personnalisée' },
] as const;
export type Period = typeof periods[number]['id'];
export interface DateFilter { period: Period; from?: string; to?: string }
export interface ActivityDay { date: string; created: number; delivered: number }
export interface DashboardActivity {
  from: string; to: string; today: string; previousFrom: string; previousTo: string;
  days: ActivityDay[];
  statuses: Partial<Record<OrderStatus, number>>;
  current: { created: number; delivered: number };
  previous: { created: number; delivered: number };
  finance?: { orderValue: number | null; averageOrderValue: number | null };
}
export interface RecentOrder {
  id: number; numero: string; client: string; zone: string; livreur: string | null;
  date: string | null; statut: OrderStatus; prix?: number | null;
}
export interface DashboardPulse {
  couriers: DelivererSummary;
  clients: number; pending: number; moving: number; delayed: number; openIncidents: number;
  recentOrders: RecentOrder[];
  attention: { id: number; type: IncidentType; numeroCommande: string; date: string }[];
}

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly api = inject(ApiService);

  activity(filter: DateFilter) {
    return this.api.get<DashboardActivity>('/dashboard/activity', apiParams({ ...filter }));
  }

  pulse() { return this.api.get<DashboardPulse>('/dashboard/pulse'); }
}

const percent = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
export function compare(current: number, previous: number): StatTrend | undefined {
  if (previous <= 0) return undefined;
  const value = (current - previous) / previous * 100;
  return {
    direction: value > 0 ? 'up' : value < 0 ? 'down' : 'flat',
    label: percent.format(value) + ' %', sentiment: 'neutral',
  };
}
