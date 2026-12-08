import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { allows } from '../../../core/permissions/permissions';
import { availableActions } from './order-action-policy';

describe('Annulation des commandes retournées', () => {
  it('propose uniquement l’annulation aux rôles opérationnels', () => {
    for (const role of ['ADMIN', 'MANAGER', 'OPERATOR'] as const) {
      expect(availableActions('RETOURNEE', permission => allows(role, permission))).toEqual(['cancel']);
    }
    expect(availableActions('RETOURNEE', permission => allows('USER', permission))).toEqual([]);
  });

  it('garde les états livré et annulé sans action d’annulation', () => {
    for (const status of ['LIVREE', 'ANNULEE']) {
      expect(availableActions(status, permission => allows('ADMIN', permission))).not.toContain('cancel');
    }
  });
});
