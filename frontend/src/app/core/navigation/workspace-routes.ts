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

const leaveEditor: CanDeactivateFn<{ mayLeave(destination: string): boolean | Promise<boolean> }> =
  (component, _route, _state, next) => component.mayLeave(next.url);

function editor(suffix: string, title: string, permission: Permission): Route {
  return {
    ...pending('orders', suffix, title, permission),
    loadComponent: () => import('../../features/commandes/pages/order-editor-page').then(m => m.OrderEditorPage),
    canDeactivate: [leaveEditor],
    runGuardsAndResolvers: 'pathParamsChange',
  };
}

export const workspaceRoutes: Routes = [
  { ...pending('overview', '', 'Tableau de bord'),
    loadComponent: () => import('../../features/dashboard/dashboard-page').then(m => m.DashboardPage) },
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
  ...[
    { suffix: '/nouveau', title: 'Nouveau client' },
    { suffix: '/:id/modifier', title: 'Modifier le client' },
  ].map(({ suffix, title }) => ({
    ...pending('clients', suffix, title, 'clients.manage'),
    loadComponent: () => import('../../features/clients/client-editor').then(m => m.ClientEditor),
    canDeactivate: [leaveEditor],
    runGuardsAndResolvers: 'pathParamsChange' as const,
  })),
  { ...pending('clients', '/:id', 'Fiche client'),
    loadComponent: () => import('../../features/clients/client-detail').then(m => m.ClientDetail) },
  { ...pending('clients'),
    loadComponent: () => import('../../features/clients/client-list').then(m => m.ClientList) },
  ...[
    { suffix: '/nouveau', title: 'Nouveau livreur' },
    { suffix: '/:id/modifier', title: 'Modifier le livreur' },
  ].map(({ suffix, title }) => ({
    ...pending('deliverers', suffix, title, 'deliverers.manage'),
    loadComponent: () => import('../../features/livreurs/deliverer-editor').then(m => m.DelivererEditor),
    canDeactivate: [leaveEditor],
    runGuardsAndResolvers: 'pathParamsChange' as const,
  })),
  { ...pending('deliverers', '/:id', 'Fiche du livreur'),
    loadComponent: () => import('../../features/livreurs/deliverer-detail').then(m => m.DelivererDetail) },
  { ...pending('deliverers'),
    loadComponent: () => import('../../features/livreurs/deliverer-list').then(m => m.DelivererList) },
  { ...pending('incidents', '/nouveau', 'Signaler un incident', 'incidents.report'),
    loadComponent: () => import('../../features/incidents/incident-report').then(m => m.IncidentReport),
    canDeactivate: [leaveEditor] },
  { ...pending('incidents', '/:id', 'Fiche incident'),
    loadComponent: () => import('../../features/incidents/incident-detail').then(m => m.IncidentDetail) },
  { ...pending('incidents'),
    loadComponent: () => import('../../features/incidents/incident-list').then(m => m.IncidentList) },
  { ...pending('statistics'),
    loadComponent: () => import('../../features/statistiques/analytics-page').then(m => m.AnalyticsPage) },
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
