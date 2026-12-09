import '@angular/compiler';
import { convertToParamMap } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { defaults, listParams, listRequest, parseOrdersQuery, statusPresentation } from './order-view';

describe('Paramètres et statuts des commandes', () => {
  it('conserve les filtres combinés et transmet le tri et la page au serveur', () => {
    const params = {
      delayed: 'true', reference: 'EXP-2030', status: 'CREEE', priority: 'URGENTE',
      plannedFrom: '2030-01-01', plannedTo: '2030-01-31', page: '2', size: '20',
      sort: 'numero', direction: 'asc',
    };
    const query = parseOrdersQuery(convertToParamMap(params), false);

    expect(listParams(query)).toEqual({ ...params, page: 2, size: 20 });
    expect(listRequest(query)).toMatchObject({
      delayed: true, reference: 'EXP-2030', status: 'CREEE', priority: 'URGENTE',
      plannedFrom: '2030-01-01', plannedTo: '2030-01-31',
      page: 2, size: 20, sort: ['numero,asc'],
    });
  });

  it('rejette des valeurs invalides et réserve le tri financier à la gestion', () => {
    const query = parseOrdersQuery(convertToParamMap({
      reference: 'adresse@example.test', status: 'UNKNOWN', priority: 'LOW',
      plannedFrom: '2030-02-30', page: '-1', size: '100', sort: 'prix', direction: 'asc',
    }), false);

    expect(query).toMatchObject(defaults);
    expect(query.reference).toBeUndefined();
    expect(query.plannedFrom).toBeUndefined();
    expect(parseOrdersQuery(convertToParamMap({
      plannedFrom: '2030-02-20', plannedTo: '2030-02-10', sort: 'prix',
    }), true)).toMatchObject({ plannedTo: undefined, sort: 'prix' });
  });

  it('utilise les badges métier et propose un libellé neutre pour un statut inconnu', () => {
    expect(statusPresentation('LIVREE').tone).toBe('success');
    expect(statusPresentation('constructor')).toEqual({ label: 'Statut inconnu', tone: 'neutral' });
  });
});
