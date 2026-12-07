import { inject, Injectable } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import type { Role } from '../models/api.models';
import { allows, type Permission } from './permissions';

@Injectable({ providedIn: 'root' })
export class PermissionService {
  private readonly auth = inject(AuthService);
  readonly roles = this.auth.roles;

  hasRole(role: Role): boolean { return this.roles().includes(role); }
  hasAnyRole(roles: readonly Role[]): boolean { return roles.some(role => this.hasRole(role)); }
  can(permission: Permission): boolean { return allows(this.auth.currentUser()?.role, permission); }
  canAll(permissions: readonly Permission[]): boolean { return permissions.every(permission => this.can(permission)); }
}
