import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { catchError, map, of, timeout } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import type { Role } from '../models/api.models';

export const sessionGuard: CanActivateChildFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const roles = route.data['roles'] as readonly Role[] | undefined;
  const login = router.createUrlTree(['/connexion'], { queryParams: { retour: state.url } });

  return auth.restore().pipe(
    timeout({ first: 5000 }),
    map(user => {
      if (!user) return login;
      return !roles || roles.includes(user.role) ? true : router.createUrlTree(['/acces-refuse']);
    }),
    catchError(() => of(login)),
  );
};
