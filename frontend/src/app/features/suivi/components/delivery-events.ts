import type { Order } from '../../../core/models/api.models';

const milestones = [
  { field: 'dateCreation', label: 'Création' },
  { field: 'dateAssignation', label: 'Attribution' },
  { field: 'datePriseEnCharge', label: 'Prise en charge' },
  { field: 'dateDebutTransit', label: 'Départ en livraison' },
  { field: 'dateLivraisonEffective', label: 'Livraison confirmée' },
] as const;

export function deliveryEvents(order: Order) {
  return milestones.flatMap(({ field, label }) => {
    const date = order[field];
    return date ? [{ label, date }] : [];
  });
}

export function lastDeliveryEvent(order: Order) {
  return deliveryEvents(order).at(-1);
}
