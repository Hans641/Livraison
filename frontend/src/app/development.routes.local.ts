import type { Routes } from '@angular/router';

export const developmentRoutes: Routes = [{
  path: 'design-system',
  title: 'Design system · Livraison',
  loadComponent: () => import('./features/design-system/design-system-page').then(m => m.DesignSystemPage),
}];
