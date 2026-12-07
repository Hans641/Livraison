export const periods = [
  { id: 'today', label: 'Aujourd’hui' }, { id: 'week', label: '7 derniers jours' },
  { id: 'days30', label: '30 derniers jours' }, { id: 'month', label: 'Ce mois' },
  { id: 'lastMonth', label: 'Mois précédent' }, { id: 'custom', label: 'Personnalisée' },
] as const;
export type Period = typeof periods[number]['id'];
export interface DateFilter { period: Period; from?: string; to?: string }

export const extendedPeriods = [
  periods[0], { id: 'yesterday', label: 'Hier' }, ...periods.slice(1, -1),
  { id: 'quarter', label: 'Ce trimestre' }, { id: 'year', label: 'Cette année' }, periods[5],
] as const;
