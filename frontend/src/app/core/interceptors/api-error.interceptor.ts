import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { ToastService } from '../../shared/components/ui/overlays/toast';
import { normalizeApiError } from '../http/api-error';

export const apiErrorInterceptor: HttpInterceptorFn = (request, next) => {
  const basePath = environment.apiBasePath;
  if (request.url !== basePath && !request.url.startsWith(basePath + '/')) return next(request);

  const authEndpoint = request.url.startsWith(basePath + '/auth/');
  const auth = authEndpoint ? undefined : inject(AuthService);
  const identity = auth?.currentUser();
  const router = authEndpoint ? undefined : inject(Router);
  const toasts = authEndpoint ? undefined : inject(ToastService);

  return next(request).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) return throwError(() => error);
      if (error.status === 401 && identity && auth?.currentUser() === identity && router) {
        auth.expireSession();
        const page = router.url;
        if (!page.startsWith('/connexion')) {
          void router.navigate(['/connexion'], { queryParams: { retour: page, expiree: 1 }, replaceUrl: true });
        }
      }
      const problem = normalizeApiError(error.status, error.error);
      if (problem.status === 403 && problem.code === 'CSRF_REJECTED') {
        toasts?.show({ title: 'Vérification de sécurité refusée', description: problem.message, tone: 'warning' });
      }
      return throwError(() => problem);
    }),
  );
};
