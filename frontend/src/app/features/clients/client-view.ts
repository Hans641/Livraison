import type { ClientMetrics, OrderStatus } from '../../core/models/api.models';

export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toLocaleUpperCase();
}

const inProgress: OrderStatus[] = ['ASSIGNEE', 'PRISE_EN_CHARGE', 'EN_TRANSIT'];

export function clientCounts(metrics: ClientMetrics) {
  const counts = metrics.byStatus;
  return {
    total: Object.values(counts).reduce((sum, count) => sum + count, 0),
    delivered: counts.LIVREE ?? 0,
    active: inProgress.reduce((sum, status) => sum + (counts[status] ?? 0), 0),
    cancelled: counts.ANNULEE ?? 0,
  };
}
