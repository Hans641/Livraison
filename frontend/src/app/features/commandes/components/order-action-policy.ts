import { Check, CircleX, CornerUpLeft, PackageCheck, Truck, UserRoundPlus } from 'lucide-angular';
import type { OrderStatus } from '../../../core/models/api.models';
import type { Permission } from '../../../core/permissions/permissions';

const activeStatuses: readonly OrderStatus[] = ['CREEE', 'ASSIGNEE', 'PRISE_EN_CHARGE', 'EN_TRANSIT'];
export const actionDefinitions = {
  assign: { label: 'Attribuer automatiquement', icon: UserRoundPlus, permission: 'orders.operate', statuses: ['CREEE'], destructive: false },
  pickup: { label: 'Prendre en charge', icon: PackageCheck, permission: 'orders.operate', statuses: ['ASSIGNEE'], destructive: false },
  start: { label: 'Démarrer la livraison', icon: Truck, permission: 'orders.operate', statuses: ['PRISE_EN_CHARGE'], destructive: false },
  deliver: { label: 'Confirmer la livraison', icon: Check, permission: 'orders.operate', statuses: ['EN_TRANSIT'], destructive: false },
  fail: { label: 'Déclarer l’échec', icon: CircleX, permission: 'orders.closeFailure', statuses: ['EN_TRANSIT'], destructive: true },
  return: { label: 'Marquer comme retournée', icon: CornerUpLeft, permission: 'orders.closeFailure', statuses: ['ECHEC_LIVRAISON'], destructive: false },
  cancel: { label: 'Annuler la commande', icon: CircleX, permission: 'orders.operate', statuses: [...activeStatuses, 'ECHEC_LIVRAISON', 'RETOURNEE'], destructive: true },
} satisfies Record<string, { label: string; icon: typeof Check; permission: Permission; statuses: readonly OrderStatus[]; destructive: boolean }>;

export type OrderAction = keyof typeof actionDefinitions;
const actions = Object.keys(actionDefinitions) as OrderAction[];

export function availableActions(status: string, can: (permission: Permission) => boolean): OrderAction[] {
  return actions.filter(action => {
    const definition = actionDefinitions[action];
    const statuses: readonly string[] = definition.statuses;
    return statuses.includes(status) && can(definition.permission);
  });
}
