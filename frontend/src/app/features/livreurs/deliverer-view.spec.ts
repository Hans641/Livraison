import '@angular/compiler';
import { convertToParamMap } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { capacityPercentage, delivererParams, onTimePercentage, parseDelivererQuery } from './deliverer-view';

describe('consultation des livreurs', () => {
  it('valide les critères de liste et conserve le contexte dans l’URL', () => {
    const params = convertToParamMap({ recherche: ' Cyclo ', zone: 'Nord', statut: 'PAUSE', page: '3', size: '20', sort: 'statut', direction: 'desc' });
    expect(delivererParams(parseDelivererQuery(params))).toMatchObject({
      recherche: 'Cyclo', zone: 'Nord', statut: 'PAUSE', page: 3, size: 20, sort: 'statut', direction: 'desc',
    });
    expect(parseDelivererQuery(convertToParamMap({ page: '-3', statut: 'NON', sort: 'telephone', size: '500' })))
      .toMatchObject({ page: 0, size: 10, sort: 'nom', statut: undefined });
  });

  it('distingue un résultat nul, un dénominateur absent et une charge supérieure au maximum de référence', () => {
    expect(capacityPercentage(0, 10)).toBe(0);
    expect(capacityPercentage(10, 0)).toBeNull();
    expect(capacityPercentage(10, null)).toBeNull();
    expect(capacityPercentage(15, 10)).toBe(150);
    const metrics = { byStatus: {}, activeWeightKg: 0, deliveredWithDates: 0, onTime: 0 };
    expect(onTimePercentage(metrics)).toBeNull();
    expect(onTimePercentage({ ...metrics, deliveredWithDates: 2 })).toBe(0);
    expect(onTimePercentage({ ...metrics, deliveredWithDates: 2, onTime: 1 })).toBe(50);
  });
});
