import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, defer, finalize, map, of, shareReplay, switchMap, tap, throwError, timeout, type Observable } from 'rxjs';
import { ApiError } from '../http/api-error';
import { apiParams } from '../http/api-params';
import { ApiService } from '../http/api.service';
import { roleNames, type AuthenticatedUser, type Role } from '../models/api.models';

export type AuthStatus = 'initializing' | 'authenticated' | 'anonymous' | 'error';
interface SessionState { status: AuthStatus; user: AuthenticatedUser | null }

function readProfile(value: unknown): AuthenticatedUser {
  if (typeof value === 'object' && value !== null) {
    const { id, username, role } = value as Partial<Record<keyof AuthenticatedUser, unknown>>;
    if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && typeof username === 'string'
      && username.trim() && roleNames.some(name => name === role)) {
      return { id, username, role: role as Role };
    }
  }
  throw new ApiError(502, 'Le profil renvoyé par le serveur est invalide.');
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly state = signal<SessionState>({ status: 'initializing', user: null });
  private pending?: Observable<AuthenticatedUser | null>;
  private revision = 0;

  readonly currentUser = computed(() => this.state().user);
  readonly authStatus = computed(() => this.state().status);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  readonly isInitializing = computed(() => this.authStatus() === 'initializing');
  readonly roles = computed<readonly Role[]>(() => {
    const user = this.currentUser();
    return user ? [user.role] : [];
  });

  ensureSession(): Observable<AuthenticatedUser | null> {
    const { status, user } = this.state();
    return status === 'initializing' ? this.restore() : of(user);
  }

  restore(): Observable<AuthenticatedUser | null> {
    // Assign the shared request only when subscribed, so an unused call holds no state.
    return defer(() => {
      if (this.pending) return this.pending;
      const revision = this.revision;
      const request = this.api.get<unknown>('/auth/me').pipe(
        timeout({ first: 6000 }),
        map(readProfile),
        map(user => {
          if (revision !== this.revision) return this.currentUser();
          this.state.set({ status: 'authenticated', user });
          return user;
        }),
        catchError((error: unknown) => {
          if (revision !== this.revision) return of(this.currentUser());
          if (error instanceof ApiError && error.status === 401) {
            this.expireSession();
            return of(null);
          }
          this.state.update(previous => ({ ...previous, status: 'error' }));
          return of(this.currentUser());
        }),
        finalize(() => { if (this.pending === request) this.pending = undefined; }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.pending = request;
      return request;
    });
  }

  login(username: string, password: string): Observable<AuthenticatedUser> {
    return this.csrf().pipe(
      switchMap(() => this.api.post<void>('/auth/login', apiParams({ username, password })).pipe(timeout({ first: 8000 }))),
      tap(() => {
        this.revision++;
        this.pending = undefined;
      }),
      switchMap(() => this.csrf()),
      switchMap(() => this.restore()),
      map(user => {
        if (!user) throw new ApiError(503, 'La session n’a pas pu être confirmée.');
        return user;
      }),
    );
  }

  logout(): Observable<void> {
    return this.csrf().pipe(
      switchMap(() => this.api.post<void>('/auth/logout', null).pipe(timeout({ first: 8000 }))),
      catchError((error: unknown) => error instanceof ApiError && error.status === 401
        ? of(undefined) : throwError(() => error)),
      tap(() => this.expireSession()),
    );
  }

  expireSession(): void {
    this.revision++;
    this.pending = undefined;
    this.state.set({ status: 'anonymous', user: null });
  }

  private csrf(): Observable<void> {
    return this.api.get<void>('/auth/csrf').pipe(timeout({ first: 8000 }));
  }
}
