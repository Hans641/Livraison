import type { LucideIconData } from 'lucide-angular';
import { CircleAlert, LayoutDashboard, Package, Route, Truck, Users } from '../../shared/components/ui/icons';
import { ChartNoAxesColumnIncreasing } from 'lucide-angular';
import type { Role } from '../models/api.models';
import { managementRoles } from '../permissions/management';

interface NavigationItem {
  path: string;
  label: string;
  icon: LucideIconData;
  roles?: readonly Role[];
}

export const navigation = {
  overview: { path: '/dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard },
  orders: { path: '/commandes', label: 'Commandes', icon: Package },
  tracking: { path: '/suivi', label: 'Suivi des livraisons', icon: Route },
  deliverers: { path: '/livreurs', label: 'Livreurs', icon: Truck, roles: managementRoles },
  clients: { path: '/clients', label: 'Clients', icon: Users },
  incidents: { path: '/incidents', label: 'Incidents', icon: CircleAlert },
  statistics: { path: '/statistiques', label: 'Statistiques', icon: ChartNoAxesColumnIncreasing, roles: managementRoles },
} satisfies Record<string, NavigationItem>;

export type NavigationId = keyof typeof navigation;

const groups: readonly { label: string; items: readonly NavigationId[] }[] = [
  { label: 'Pilotage', items: ['overview', 'orders', 'tracking'] },
  { label: 'Gestion', items: ['deliverers', 'clients', 'incidents', 'statistics'] },
];

export function navigationForRole(role: Role | undefined) {
  if (!role) return [];
  return groups.map(group => ({
    label: group.label,
    items: group.items.flatMap(id => {
      const item: NavigationItem = navigation[id];
      return !item.roles || item.roles.includes(role) ? [{ id, ...item }] : [];
    }),
  })).filter(group => group.items.length > 0);
}

export interface Breadcrumb {
  label: string;
  path?: string;
}

export function breadcrumbsFor(title: string, section?: NavigationId): readonly Breadcrumb[] {
  if (!section) return title ? [{ label: title }] : [];
  if (section === 'overview') return [];
  const item = navigation[section];
  const trail: Breadcrumb[] = [{ label: 'Accueil', path: navigation.overview.path }];
  if (item.label !== title) trail.push({ label: item.label, path: item.path });
  trail.push({ label: title });
  return trail;
}
