import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import type { Order } from '../../core/models/api.models';
import { editableOrder, estimatePayload, makeOrderForm, orderPayload } from './order-form-model';

const delivery = {
  adresseEnlevement: ' Dépôt A ', adresseLivraison: 'Dépôt B',
  datePrevue: '2032-10-12T13:45', priorite: 'URGENTE', zone: 'Nord', poids: 3.5, volume: 0.25, distance: 12.5,
} as const;

describe('Formulaire de commande', () => {
  it('requiert un client et les coordonnées du colis, avec priorité normale par défaut', () => {
    const form = makeOrderForm();
    expect(form.invalid).toBe(true);
    expect(form.controls.priorite.value).toBe('NORMALE');
    form.setValue({ ...delivery, clientId: 42 });
    expect(form.valid).toBe(true);
    expect(orderPayload(form.getRawValue())).toEqual({ ...delivery, adresseEnlevement: 'Dépôt A' });
  });

  it('détecte les espaces seuls, valeurs non positives et dates inexistantes', () => {
    const form = makeOrderForm();
    form.setValue({ ...delivery, clientId: 42, adresseLivraison: '  ', volume: 0, datePrevue: '2032-02-30T11:00' });
    expect(form.controls.adresseLivraison.hasError('required')).toBe(true);
    expect(form.controls.volume.hasError('positive')).toBe(true);
    expect(form.controls.datePrevue.hasError('dateTime')).toBe(true);
    expect(estimatePayload(form.getRawValue())).toBeUndefined();
  });

  it('verrouille le client en modification et conserve la précision de la date inchangée', () => {
    const order: Order = {
      ...delivery, id: 7, numero: 'TEST-7', clientId: 42, nomClient: 'Atelier',
      statut: 'CREEE', datePrevue: '2032-10-12T13:45:32.123456', prix: 500,
      dateCreation: null, dateAssignation: null, datePriseEnCharge: null, dateDebutTransit: null,
      dateLivraisonEffective: null, livreurId: null, nomLivreur: null, enRetard: false,
    };
    const form = makeOrderForm(order);
    expect(form.valid).toBe(true);
    expect(form.controls.clientId.disabled).toBe(true);
    const request = orderPayload(form.getRawValue(), order);
    expect(request?.datePrevue).toBe(order.datePrevue);
    expect(request).not.toHaveProperty('clientId');
    expect(estimatePayload(form.getRawValue())).toEqual({ distance: 12.5, poids: 3.5, volume: 0.25, priorite: 'URGENTE' });
    expect(editableOrder(order.statut)).toBe(true);
    expect(editableOrder('LIVREE')).toBe(false);
    expect(editableOrder('ANNULEE')).toBe(false);
    expect(editableOrder('ASSIGNEE')).toBe(false);
  });
});
