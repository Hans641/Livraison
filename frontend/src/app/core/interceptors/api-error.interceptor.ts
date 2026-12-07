import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { normalizeApiError } from '../http/api-error';

export const apiErrorInterceptor: HttpInterceptorFn = (request, next) => {
  const basePath = environment.apiBasePath;
  if (request.url !== basePath && !request.url.startsWith(basePath + '/')) return next(request);

  return next(request).pipe(
    catchError((error: unknown) => throwError(() =>
      error instanceof HttpErrorResponse ? normalizeApiError(error.status, error.error) : error,
    )),
  );
};
