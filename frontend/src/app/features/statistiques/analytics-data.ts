export const sections = [
  { id: 'overview', label: 'Vue générale', series: 'Commandes créées' },
  { id: 'orders', label: 'Commandes', series: 'Commandes créées' },
  { id: 'deliveries', label: 'Livraisons', series: 'Livraisons terminées' },
  { id: 'drivers', label: 'Livreurs', series: 'Livraisons terminées' },
  { id: 'clients', label: 'Clients', series: 'Clients distincts par intervalle' },
  { id: 'incidents', label: 'Incidents', series: 'Signalements' },
  { id: 'finance', label: 'Finances', series: 'Montants commandés · Ar' },
] as const;
export type Section = typeof sections[number]['id'];
export interface Filters {
  section: Section;
  period: string;
  from: string;
  to: string;
  compare: string;
  refFrom: string;
  refTo: string;
  zone: string;
  driver: number | null;
  page: number;
  sort: 'volume' | 'label';
}
export interface Range { from: string; to: string }
export interface Metric { label: string; unit: string; definition: string; value: number | null; reference: number | null }
export interface Row { label: string; id: number | null; value: number | null; detail: number | null; share: number | null }
export interface AnalyticsReport {
  section: Section;
  period: Range;
  reference: Range | null;
  generatedAt: string;
  zone: string | null;
  driver: number | null;
  metrics: readonly Metric[];
  series: readonly Row[];
  referenceSeries: readonly Row[];
  breakdown: string;
  rows: readonly Row[];
  page: number;
  hasNext: boolean;
  heatmap: readonly Row[];
}

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
export const formatNumber = (value: number | null) => value === null ? 'Indisponible' : number.format(value);
export function variation(metric: Metric, comparable: boolean): string {
  if (metric.value === null || metric.reference === null || !comparable) return 'Indisponible';
  const difference = metric.value - metric.reference;
  const relative = metric.reference === 0 ? '' : ' · ' + signed.format(difference / metric.reference * 100) + ' %';
  return signed.format(difference) + (metric.unit === '%' ? ' points' : relative);
}

export function rangeDays(range: Range): number {
  return (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000 + 1;
}

export interface HistoricalDistanceStats {
  nombreLivraisons: number;
  distanceTotaleParcourue: number | null;
  chiffreAffaires: number | null;
}

export function distanceMetrics(stats: HistoricalDistanceStats) {
  const total = stats.distanceTotaleParcourue;
  const average = total == null ? null : stats.nombreLivraisons > 0 ? total / stats.nombreLivraisons : 0;
  const revenue = total == null ? null : total === 0 ? 0 : stats.chiffreAffaires == null ? null : stats.chiffreAffaires / total;
  return [
    { label: 'Distance totale', value: total, decimals: 0, unit: 'km' },
    { label: 'Distance moyenne', value: average, decimals: 1, unit: 'km' },
    { label: 'Revenu par kilomètre', value: revenue, decimals: 0, unit: 'Ar/km' },
  ];
}

export function formatHistoricalMetric(value: number | null, decimals: number): string {
  const precision = { minimumFractionDigits: decimals, maximumFractionDigits: decimals, roundingMode: 'halfEven' };
  return value != null && Number.isFinite(value)
    ? new Intl.NumberFormat('fr-FR', precision).format(value)
    : '—';
}
