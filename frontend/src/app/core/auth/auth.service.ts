import { inject, Injectable, signal } from '@angular/core';
import { catchError, of, switchMap, tap, throwError } from 'rxjs';
import { ApiError } from '../http/api-error';
import { apiParams } from '../http/api-params';
import { ApiService } from '../http/api.service';
import type { AuthenticatedUser } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly identity = signal<AuthenticatedUser | null>(null);
  readonly user = this.identity.asReadonly();

  restore() {
    return this.api.get<AuthenticatedUser>('/auth/me').pipe(
      tap(user => this.identity.set(user)),
      catchError((error: unknown) => {
        this.identity.set(null);
        return error instanceof ApiError && error.status === 401 ? of(null) : throwError(() => error);
      }),
    );
  }

  login(username: string, password: string) {
    return this.api.get<unknown>('/auth/csrf').pipe(
      switchMap(() => this.api.post<unknown>('/auth/login', apiParams({ username, password }))),
      switchMap(() => this.api.get<unknown>('/auth/csrf')),
      switchMap(() => this.restore()),
    );
  }

  logout() {
    return this.api.post<void>('/auth/logout', null).pipe(tap(() => this.identity.set(null)));
  }
}
