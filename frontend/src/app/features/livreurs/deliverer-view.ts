import type { ParamMap } from '@angular/router';
import type { DelivererPerformance, DelivererStatus } from '../../core/models/api.models';
import { delivererBadges } from '../../shared/components/ui/status-badge/status-badge';

export const statuses = Object.keys(delivererBadges) as DelivererStatus[];
export const sortFields = ['nom', 'vehicule', 'zoneActivite', 'statut', 'capaciteMaximale'] as const;
export type SortField = typeof sortFields[number];
export const sizes = [10, 20, 50] as const;
export interface DelivererQuery {
  recherche?: string;
  statut?: DelivererStatus;
  zone?: string;
  vehicule?: string;
  page: number;
  size: number;
  sort: SortField;
  direction: 'asc' | 'desc';
}

export function parseDelivererQuery(params: ParamMap): DelivererQuery {
  const text = (key: string) => params.get(key)?.trim().slice(0, 100) || undefined;
  const page = params.get('page') ?? '';
  const sort = sortFields.find(field => field === params.get('sort'));
  return {
    recherche: text('recherche'), zone: text('zone'), vehicule: text('vehicule'),
    statut: statuses.find(status => status === params.get('statut')),
    page: /^[0-9]{1,6}$/.test(page) ? Math.min(Number(page), 100_000) : 0,
    size: sizes.find(size => String(size) === params.get('size')) ?? 10,
    sort: sort ?? 'nom',
    direction: sort && params.get('direction') === 'desc' ? 'desc' : 'asc',
  };
}

export function delivererParams(query: DelivererQuery) {
  return { ...query, page: query.page || undefined, size: query.size === 10 ? undefined : query.size,
    sort: query.sort === 'nom' && query.direction === 'asc' ? undefined : query.sort,
    direction: query.direction === 'asc' ? undefined : query.direction };
}

export function onTimePercentage(metrics: DelivererPerformance): number | null {
  return metrics.deliveredWithDates > 0 ? 100 * metrics.onTime / metrics.deliveredWithDates : null;
}

export function capacityPercentage(weight: number, maximum: number | null): number | null {
  return maximum !== null && maximum > 0 && Number.isFinite(maximum) && Number.isFinite(weight) && weight >= 0
    ? 100 * weight / maximum : null;
}
