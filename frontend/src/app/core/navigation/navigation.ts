import type { LucideIconData } from 'lucide-angular';
import { CircleAlert, LayoutDashboard, Package, Route, Truck, Users } from '../../shared/components/ui/icons';
import { ChartNoAxesColumnIncreasing } from 'lucide-angular';
import type { Role } from '../models/api.models';
import { allows, type Permission } from '../permissions/permissions';

interface NavigationItem {
  path: string;
  label: string;
  icon: LucideIconData;
  permission: Permission;
}

export const navigation = {
  overview: { path: '/dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard, permission: 'dashboard.view' },
  orders: { path: '/commandes', label: 'Commandes', icon: Package, permission: 'orders.read' },
  tracking: { path: '/suivi', label: 'Suivi des livraisons', icon: Route, permission: 'tracking.read' },
  deliverers: { path: '/livreurs', label: 'Livreurs', icon: Truck, permission: 'deliverers.manage' },
  clients: { path: '/clients', label: 'Clients', icon: Users, permission: 'clients.read' },
  incidents: { path: '/incidents', label: 'Incidents', icon: CircleAlert, permission: 'incidents.read' },
  statistics: { path: '/statistiques', label: 'Statistiques', icon: ChartNoAxesColumnIncreasing, permission: 'statistics.read' },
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
      return allows(role, item.permission) ? [{ id, ...item }] : [];
    }),
  })).filter(group => group.items.length > 0);
}

export interface Breadcrumb {
  label: string;
  path?: string;
  queryParams?: Record<string, string | number | undefined>;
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
