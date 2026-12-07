import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { compare } from './dashboard-data';

describe('comparaison du tableau de bord', () => {
  it('laisse la variation indisponible lorsque le dénominateur est nul', () => {
    expect(compare(0, 0)).toBeUndefined();
    expect(compare(12, 0)).toBeUndefined();
  });

  it('affiche une direction sans qualifier automatiquement l’évolution', () => {
    expect(compare(4, 2)).toEqual({ direction: 'up', label: '+100 %', sentiment: 'neutral' });
    expect(compare(1, 2)).toEqual({ direction: 'down', label: '-50 %', sentiment: 'neutral' });
    expect(compare(3, 3)).toEqual({ direction: 'flat', label: '0 %', sentiment: 'neutral' });
  });
});
