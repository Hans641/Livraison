import type { Route, Routes } from '@angular/router';
import { developmentRoutes } from './development.routes';
import { sessionGuard } from './core/guards/session.guard';
import type { Role } from './core/models/api.models';
import { managementRoles } from './core/permissions/management';

function pending(path: string, title: string, roles?: readonly Role[]): Route {
  return {
    path,
    title,
    data: { roles },
    loadComponent: () => import('./shared/components/pending-page').then(m => m.PendingPage),
  };
}

const workspaceRoutes: Routes = [
  pending('dashboard', 'Tableau de bord'),
  pending('commandes', 'Commandes'),
  pending('commandes/nouvelle', 'Nouvelle commande', managementRoles),
  pending('commandes/:id/modifier', 'Modifier la commande', managementRoles),
  pending('commandes/:id', 'Détail de la commande'),
  pending('suivi', 'Suivi'),
  pending('clients', 'Clients'),
  pending('livreurs', 'Livreurs', managementRoles),
  pending('livreurs/nouveau', 'Nouveau livreur', managementRoles),
  pending('livreurs/:id/modifier', 'Modifier le livreur', managementRoles),
  pending('incidents', 'Incidents'),
  pending('statistiques', 'Statistiques', managementRoles),
];

export const routes: Routes = [
  ...developmentRoutes,
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'connexion',
    title: 'Connexion',
    loadComponent: () => import('./features/auth/connection-page').then(m => m.ConnectionPage),
  },
  {
    path: 'acces-refuse',
    title: 'Accès refusé',
    loadComponent: () => import('./features/errors/route-error-page').then(m => m.RouteErrorPage),
  },
  {
    path: '',
    canActivateChild: [sessionGuard],
    loadComponent: () => import('./layouts/dashboard-layout/dashboard-layout').then(m => m.DashboardLayout),
    children: workspaceRoutes,
  },
  {
    path: '**',
    title: 'Page introuvable',
    loadComponent: () => import('./features/errors/route-error-page').then(m => m.RouteErrorPage),
  },
];
