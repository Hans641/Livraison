import type { Routes } from '@angular/router';
import { developmentRoutes } from './development.routes';
import { authGuard, guestGuard, permissionGuard } from './core/guards/session.guard';
import { navigation } from './core/navigation/navigation';
import { workspaceRoutes } from './core/navigation/workspace-routes';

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
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/connection-page').then(m => m.ConnectionPage),
      },
      { path: 'acces-refuse', title: 'Accès refusé', data: { denied: true }, loadComponent: errorPage },
    ],
  },
  {
    path: '',
    canActivateChild: [authGuard, permissionGuard],
    loadComponent: () => import('./layouts/dashboard-layout/dashboard-layout').then(m => m.DashboardLayout),
    children: workspaceRoutes,
  },
  {
    path: '',
    loadComponent: authLayout,
    children: [{ path: '**', title: 'Page introuvable', loadComponent: errorPage }],
  },
];
