import type { ParamMap } from '@angular/router';
import type { OrderListRequest, OrderPriority, OrderStatus } from '../../core/models/api.models';
import { orderBadges } from '../../shared/components/ui/status-badge/status-badge';

export const priorities: Readonly<Record<OrderPriority, string>> = {
  NORMALE: 'Normale', URGENTE: 'Urgente', TRES_URGENTE: 'Très urgente',
};
export const orderStatuses = Object.keys(orderBadges) as OrderStatus[];
export const orderPriorities = Object.keys(priorities) as OrderPriority[];

export function statusPresentation(status: string) {
  return Object.hasOwn(orderBadges, status) ? orderBadges[status as OrderStatus]
    : { label: 'Statut inconnu', tone: 'neutral' } as const;
}

export const pageSizes = [10, 20, 50] as const;
export type OrderSortKey = 'datePrevue' | 'numero' | 'statut' | 'prix';

export interface OrdersQuery {
  delayed?: true;
  reference?: string;
  status?: OrderStatus;
  priority?: OrderPriority;
  plannedFrom?: string;
  plannedTo?: string;
  page: number;
  size: number;
  sort: OrderSortKey;
  direction: 'asc' | 'desc';
}

export const defaults: OrdersQuery = { page: 0, size: 10, sort: 'datePrevue', direction: 'desc' };

export function parseDate(value: string | null): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return undefined;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? undefined : value;
}

export function isReference(value: string): boolean { return /^[A-Za-z0-9-]{1,64}$/.test(value); }

export function validSort(value: string | null, financials: boolean): value is OrderSortKey {
  return value === 'datePrevue' || value === 'numero' || value === 'statut' || financials && value === 'prix';
}

export function parseOrdersQuery(params: ParamMap, financials: boolean): OrdersQuery {
  const reference = params.get('reference');
  const status = orderStatuses.find(value => value === params.get('status'));
  const priority = orderPriorities.find(value => value === params.get('priority'));
  const plannedFrom = parseDate(params.get('plannedFrom'));
  const plannedTo = parseDate(params.get('plannedTo'));
  const page = /^(?:0|[1-9]\d{0,5})$/.test(params.get('page') ?? '') ? Number(params.get('page')) : 0;
  const size = pageSizes.find(value => String(value) === params.get('size')) ?? defaults.size;
  const sort = params.get('sort');
  const acceptedSort = validSort(sort, financials);
  return {
    ...(params.get("delayed") === "true" ? { delayed: true } as const : {}),
    reference: reference && isReference(reference) ? reference : undefined,
    status,
    priority,
    plannedFrom,
    plannedTo: plannedFrom && plannedTo && plannedFrom > plannedTo ? undefined : plannedTo,
    page: Math.min(page, 100_000),
    size,
    sort: acceptedSort ? sort : defaults.sort,
    direction: acceptedSort && params.get('direction') === 'asc' ? 'asc' : 'desc',
  };
}

export function listParams(query: OrdersQuery): Record<string, string | number | undefined> {
  return {
    ...(query.delayed ? { delayed: "true" } : {}),
    reference: query.reference, status: query.status, priority: query.priority,
    plannedFrom: query.plannedFrom, plannedTo: query.plannedTo,
    page: query.page || undefined, size: query.size === defaults.size ? undefined : query.size,
    sort: query.sort === defaults.sort && query.direction === defaults.direction ? undefined : query.sort,
    direction: query.direction === 'desc' ? undefined : query.direction,
  };
}

export function listRequest(query: OrdersQuery): OrderListRequest {
  const { sort, direction, ...filters } = query;
  return { ...filters, sort: [sort + ',' + direction] };
}

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' });
const timeFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const money = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export function formatDate(value: string | null | undefined, includeTime = false): string {
  if (!value) return '—';
  const iso = value.length === 10 ? value + 'T00:00:00Z' : value + 'Z';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : (includeTime ? timeFormat : dateFormat).format(date);
}

export function formatAmount(value: number | null | undefined): string {
  return value == null ? '—' : money.format(value) + ' Ar';
}
