import { describe, expect, it } from 'vitest';
import { distanceMetrics, formatHistoricalMetric } from './analytics-data';

describe('Indicateurs kilométriques historiques', () => {
  it('utilise les agrégats de commandes livrées et la précision Thymeleaf', () => {
    const result = distanceMetrics({ nombreLivraisons: 3, distanceTotaleParcourue: 20.5, chiffreAffaires: 300 });
    expect(result.map(metric => formatHistoricalMetric(metric.value, metric.decimals))).toEqual(['20', '6,8', '15']);
  });

  it('gère une population vide et un total de distance nul', () => {
    for (const count of [0, 2]) {
      const result = distanceMetrics({ nombreLivraisons: count, distanceTotaleParcourue: 0, chiffreAffaires: 300 });
      expect(result.map(metric => metric.value)).toEqual([0, 0, 0]);
    }
  });

  it('affiche une valeur indisponible pour les agrégats absents ou non finis', () => {
    const result = distanceMetrics({ nombreLivraisons: 2, distanceTotaleParcourue: null, chiffreAffaires: null });
    expect(result.map(metric => formatHistoricalMetric(metric.value, metric.decimals))).toEqual(['—', '—', '—']);
    expect(formatHistoricalMetric(Infinity, 0)).toBe('—');
    expect(formatHistoricalMetric(NaN, 0)).toBe('—');
  });
});
