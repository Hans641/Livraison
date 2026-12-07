import type { CanDeactivateFn, Route, Routes } from '@angular/router';
import type { Role } from '../models/api.models';
import { allows, type Permission } from '../permissions/permissions';
import { navigation, type NavigationId } from './navigation';

function pending(section: NavigationId, suffix = '', title?: string, permission?: Permission): Route {
  const item = navigation[section];
  return {
    path: item.path.slice(1) + suffix,
    title: title ?? item.label,
    data: { section, permission: permission ?? item.permission },
    loadComponent: () => import('../../shared/components/pending-page').then(m => m.PendingPage),
  };
}

const leaveOrderEditor: CanDeactivateFn<import('../../features/commandes/pages/order-editor-page').OrderEditorPage> =
  (component, _route, _state, next) => component.mayLeave(next.url);

function editor(suffix: string, title: string, permission: Permission): Route {
  return {
    ...pending('orders', suffix, title, permission),
    loadComponent: () => import('../../features/commandes/pages/order-editor-page').then(m => m.OrderEditorPage),
    canDeactivate: [leaveOrderEditor],
    runGuardsAndResolvers: 'pathParamsChange',
  };
}

const leaveDelivererEditor: CanDeactivateFn<import('../../features/livreurs/deliverer-editor').DelivererEditor> =
  (component, _route, _state, next) => component.mayLeave(next.url);

export const workspaceRoutes: Routes = [
  pending('overview'),
  editor('/nouvelle', 'Nouvelle commande', 'orders.create'),
  editor('/:id/modifier', 'Modifier la commande', 'orders.update'),
  { ...pending('orders', '/:id', 'Détail de la commande'),
    loadComponent: () => import('../../features/commandes/pages/order-detail').then(m => m.OrderDetail) },
  { ...pending('orders'),
    loadComponent: () => import('../../features/commandes/pages/orders-list').then(m => m.OrdersList) },
  { ...pending('tracking', '/:id', 'Détail du suivi'), data: { section: 'tracking', permission: 'tracking.read' },
    loadComponent: () => import('../../features/commandes/pages/order-detail').then(m => m.OrderDetail) },
  { ...pending('tracking'),
    loadComponent: () => import('../../features/commandes/pages/orders-list').then(m => m.OrdersList) },
  pending('clients'),
  ...[
    { suffix: '/nouveau', title: 'Nouveau livreur' },
    { suffix: '/:id/modifier', title: 'Modifier le livreur' },
  ].map(({ suffix, title }) => ({
    ...pending('deliverers', suffix, title, 'deliverers.manage'),
    loadComponent: () => import('../../features/livreurs/deliverer-editor').then(m => m.DelivererEditor),
    canDeactivate: [leaveDelivererEditor],
    runGuardsAndResolvers: 'pathParamsChange' as const,
  })),
  { ...pending('deliverers', '/:id', 'Fiche du livreur'),
    loadComponent: () => import('../../features/livreurs/deliverer-detail').then(m => m.DelivererDetail) },
  { ...pending('deliverers'),
    loadComponent: () => import('../../features/livreurs/deliverer-list').then(m => m.DelivererList) },
  pending('incidents'),
  pending('statistics'),
];

export function authorizedReturnUrl(candidate: string | null | undefined, role?: Role): string {
  const fallback = navigation.overview.path;
  if (!candidate || candidate.length > 2048 || /[\\\s\u0000-\u001f\u007f]/.test(candidate)) return fallback;
  try {
    decodeURI(candidate);
  } catch {
    return fallback;
  }

  const path = candidate.split(/[?#]/, 1)[0];
  const parts = path?.slice(1).split('/');
  if (!path?.startsWith('/') || !parts) return fallback;

  const route = workspaceRoutes.find(entry => {
    const segments = entry.path?.split('/');
    return segments?.length === parts.length && segments.every((segment, index) => {
      const part = parts[index];
      return segment === ':id' ? part !== undefined && /^[1-9]\d{0,18}$/.test(part) : segment === part;
    });
  });
  const permission = route?.data?.['permission'] as Permission | undefined;
  return permission && allows(role, permission) ? candidate : fallback;
}
