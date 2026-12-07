import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import type { Order } from '../../../core/models/api.models';
import { availableActions } from '../../commandes/components/order-action-policy';
import { deliveryEvents, lastDeliveryEvent } from './delivery-events';

describe('suivi opérationnel', () => {
  it('présente uniquement les jalons renseignés, indépendamment du statut actuel', () => {
    const order = {
      statut: 'ANNULEE', dateCreation: '2030-03-08T08:00', dateAssignation: '2030-03-08T09:00',
      datePriseEnCharge: null, dateDebutTransit: null, dateLivraisonEffective: null,
    } as Order;
    expect(deliveryEvents(order).map(event => event.label)).toEqual(['Création', 'Attribution']);
    expect(lastDeliveryEvent(order)).toEqual({ label: 'Attribution', date: '2030-03-08T09:00' });
  });

  it('limite les actions proposées aux transitions et permissions établies', () => {
    const operational = (permission: string) => permission === 'orders.operate';
    expect(availableActions('CREEE', operational)).toEqual(['assign', 'cancel']);
    expect(availableActions('ASSIGNEE', operational)).not.toContain('assign');
    expect(availableActions('EN_TRANSIT', operational)).toEqual(['deliver', 'cancel']);
    expect(availableActions('EN_TRANSIT', () => false)).toEqual([]);
    expect(availableActions('ECHEC_LIVRAISON', () => true)).toContain('return');
  });
});
