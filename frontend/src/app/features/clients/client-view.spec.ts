import { describe, expect, it } from 'vitest';
import { clientCounts, initials } from './client-view';

describe('fiche client', () => {
  it('compte les statuts persistés sans assimiler une commande créée à une livraison en cours', () => {
    expect(clientCounts({
      byStatus: { CREEE: 2, ASSIGNEE: 1, EN_TRANSIT: 1, LIVREE: 3, ANNULEE: 1, RETOURNEE: 1 },
      lastOrder: null, orderValue: null,
    })).toEqual({ total: 9, delivered: 3, active: 2, cancelled: 1 });
  });

  it('initialise les compteurs vides et extrait les initiales de l’identité affichée', () => {
    expect(clientCounts({ byStatus: {}, lastOrder: null, orderValue: null })).toEqual({ total: 0, delivered: 0, active: 0, cancelled: 0 });
    expect(initials('  Équipe   Rivage  ')).toBe('ÉR');
  });
});
