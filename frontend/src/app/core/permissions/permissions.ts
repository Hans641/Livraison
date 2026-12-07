import { roleNames, type Role } from '../models/api.models';

const management = ['ADMIN', 'MANAGER'] as const;
const operations = ['ADMIN', 'MANAGER', 'OPERATOR'] as const;

const policy = {
  'dashboard.view': roleNames,
  'orders.read': operations,
  'orders.create': management,
  'orders.update': management,
  'orders.operate': operations,
  'orders.closeFailure': management,
  'tracking.read': operations,
  'clients.read': operations,
  'clients.manage': management,
  'deliverers.read': operations,
  'deliverers.manage': management,
  'incidents.read': operations,
  'incidents.report': operations,
  'incidents.resolve': management,
  'statistics.read': management,
  'finance.read': management,
} satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof policy;

export function allows(role: Role | undefined, permission: Permission): boolean {
  const roles: readonly Role[] = policy[permission];
  return role !== undefined && roles.includes(role);
}
