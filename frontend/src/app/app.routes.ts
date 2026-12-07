import type { Route, Routes } from '@angular/router';
import { developmentRoutes } from './development.routes';
import { sessionGuard } from './core/guards/session.guard';
import type { Role } from './core/models/api.models';
import { navigation, type NavigationId } from './core/navigation/navigation';
import { managementRoles } from './core/permissions/management';

function pending(section: NavigationId, suffix = '', title?: string, roles?: readonly Role[]): Route {
  const item = navigation[section];
  return {
    path: item.path.slice(1) + suffix,
    title: title ?? item.label,
    data: { section, roles: roles ?? ('roles' in item ? item.roles : undefined) },
    loadComponent: () => import('./shared/components/pending-page').then(m => m.PendingPage),
  };
}

const workspaceRoutes: Routes = [
  pending('overview'),
  pending('orders', '/nouvelle', 'Nouvelle commande', managementRoles),
  pending('orders', '/:id/modifier', 'Modifier la commande', managementRoles),
  pending('orders', '/:id', 'Détail de la commande'),
  pending('orders'),
  pending('tracking'),
  pending('clients'),
  pending('deliverers', '/nouveau', 'Nouveau livreur'),
  pending('deliverers', '/:id/modifier', 'Modifier le livreur'),
  pending('deliverers'),
  pending('incidents'),
  pending('statistics'),
];

const authLayout = () => import('./layouts/auth-layout/auth-layout').then(m => m.AuthLayout);
const errorPage = () => import('./features/errors/route-error-page').then(m => m.RouteErrorPage);

export const routes: Routes = [
  ...developmentRoutes,
  { path: '', pathMatch: 'full', redirectTo: navigation.overview.path },
  {
    path: '',
    loadComponent: authLayout,
    children: [
      {
        path: 'connexion',
        title: 'Connexion',
        loadComponent: () => import('./features/auth/connection-page').then(m => m.ConnectionPage),
      },
      { path: 'acces-refuse', title: 'Accès refusé', loadComponent: errorPage },
    ],
  },
  {
    path: '',
    canActivateChild: [sessionGuard],
    loadComponent: () => import('./layouts/dashboard-layout/dashboard-layout').then(m => m.DashboardLayout),
    children: workspaceRoutes,
  },
  {
    path: '',
    loadComponent: authLayout,
    children: [{ path: '**', title: 'Page introuvable', loadComponent: errorPage }],
  },
];
