import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { authorizedReturnUrl } from '../navigation/workspace-routes';
import { PermissionService } from '../permissions/permission.service';
import type { Permission } from '../permissions/permissions';

export const authGuard: CanActivateChildFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureSession().pipe(map(user => user ? true :
    router.createUrlTree(['/connexion'], { queryParams: { retour: state.url } })));
};

export const permissionGuard: CanActivateChildFn = route => {
  const auth = inject(AuthService);
  const permissions = inject(PermissionService);
  const router = inject(Router);
  const required = route.data['permission'] as Permission | undefined;
  return auth.ensureSession().pipe(map(user =>
    !user || !required || permissions.can(required) ? true : router.createUrlTree(['/acces-refuse']),
  ));
};

export const guestGuard: CanActivateFn = route => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureSession().pipe(map(user => user
    ? router.parseUrl(authorizedReturnUrl(route.queryParamMap.get('retour'), user.role))
    : true));
};
