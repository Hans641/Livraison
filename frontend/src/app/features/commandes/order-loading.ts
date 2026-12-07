import { catchError, map, of, startWith, type Observable } from 'rxjs';
import { ApiError } from '../../core/http/api-error';

export type OrderLoad<T> =
  | { loading: true; data?: undefined; error?: undefined }
  | { loading: false; data: T; error?: undefined }
  | { loading: false; data?: undefined; error: ApiError };

export function loadOrderData<T>(request: Observable<T>): Observable<OrderLoad<T>> {
  return request.pipe(
    map((data): OrderLoad<T> => ({ loading: false, data })),
    catchError((error: unknown) => of<OrderLoad<T>>({ loading: false,
      error: error instanceof ApiError ? error : new ApiError(0, 'Le chargement a échoué.') })),
    startWith<OrderLoad<T>>({ loading: true }),
  );
}
