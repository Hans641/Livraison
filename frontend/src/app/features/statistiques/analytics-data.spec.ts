import { describe, expect, it } from 'vitest';
import { rangeDays, variation, type Metric } from './analytics-data';

const metric: Metric = { label: 'Volume', unit: 'nombre', definition: '', value: 30, reference: 20 };

describe('Comparaisons analytiques', () => {
  it('calcule l’écart et la variation seulement pour un dénominateur non nul', () => {
    expect(variation(metric, true)).toBe('+10 · +50 %');
    expect(variation({ ...metric, reference: 0 }, true)).toBe('+30');
  });

  it('distingue les points des pourcentages et les valeurs indisponibles', () => {
    expect(variation({ ...metric, unit: '%' }, true)).toBe('+10 points');
    expect(variation(metric, false)).toBe('Indisponible');
    expect(variation({ ...metric, value: null }, true)).toBe('Indisponible');
  });

  it('inclut le jour bissextile avec les deux bornes civiles', () => {
    expect(rangeDays({ from: '2024-02-28', to: '2024-03-01' })).toBe(3);
  });
});
