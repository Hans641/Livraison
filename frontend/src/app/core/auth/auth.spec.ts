import '@angular/compiler';
import { PlatformLocation } from '@angular/common';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector, DOCUMENT, type EnvironmentInjector, Injector, PendingTasks, PLATFORM_ID, runInInjectionContext, ɵINJECTOR_SCOPE } from '@angular/core';
import { ActivatedRouteSnapshot, convertToParamMap, DefaultUrlSerializer, Router, type GuardResult, type MaybeAsync, type RouterStateSnapshot, type UrlTree } from '@angular/router';
import { firstValueFrom, isObservable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authGuard, guestGuard, permissionGuard } from '../guards/session.guard';
import { ApiService } from '../http/api.service';
import { apiErrorInterceptor } from '../interceptors/api-error.interceptor';
import { authorizedReturnUrl } from '../navigation/workspace-routes';
import { PermissionService } from '../permissions/permission.service';
import { ToastService } from '../../shared/components/ui/overlays/toast';
import { AuthService } from './auth.service';

function resolveGuard(result: MaybeAsync<GuardResult>): Promise<GuardResult> {
  return isObservable(result) ? firstValueFrom(result) : Promise.resolve(result);
}

const profile = { id: 1, username: 'profile-test', role: 'OPERATOR' } as const;

describe('sessions Angular', () => {
  let injector: EnvironmentInjector;
  let http: HttpTestingController;
  let auth: AuthService;
  const navigate = vi.fn(() => Promise.resolve(true));

  beforeEach(() => {
    navigate.mockClear();
    const serializer = new DefaultUrlSerializer();
    injector = createEnvironmentInjector([
      provideHttpClient(withInterceptors([apiErrorInterceptor])), provideHttpClientTesting(),
      AuthService, ApiService, PermissionService, ToastService,
      { provide: DOCUMENT, useValue: { cookie: 'XSRF-TOKEN=test-xsrf' } },
      { provide: PLATFORM_ID, useValue: 'browser' },
      { provide: PlatformLocation, useValue: { href: 'http://127.0.0.1:4200/app/' } },
      { provide: ɵINJECTOR_SCOPE, useValue: 'root' },
      { provide: PendingTasks, useValue: { add: () => () => {} } },
      { provide: Router, useValue: {
        url: '/commandes/42',
        navigate,
        createUrlTree: (commands: string[], extras?: { queryParams?: Record<string, string> }): UrlTree => {
          const tree = serializer.parse(commands.join('/'));
          if (extras?.queryParams) tree.queryParams = extras.queryParams;
          return tree;
        },
        parseUrl: (path: string) => serializer.parse(path),
      } },
    ], Injector.NULL as EnvironmentInjector);
    http = injector.get(HttpTestingController);
    auth = injector.get(AuthService);
  });

  afterEach(() => {
    http.verify();
    injector.destroy();
  });

  async function authenticate() {
    const session = firstValueFrom(auth.restore());
    http.expectOne('/api/auth/me').flush(profile);
    await session;
  }

  it('partage les restaurations concurrentes et conserve un profil vérifié', async () => {
    const first = firstValueFrom(auth.ensureSession());
    const second = firstValueFrom(auth.restore());
    http.expectOne('/api/auth/me').flush(profile);
    await expect(Promise.all([first, second])).resolves.toEqual([profile, profile]);
    expect(auth.authStatus()).toBe('authenticated');
    expect(auth.roles()).toEqual(['OPERATOR']);
    await expect(firstValueFrom(auth.ensureSession())).resolves.toEqual(profile);
  });

  it('se connecte par formulaire après CSRF et recharge le profil', async () => {
    const result = firstValueFrom(auth.login(profile.username, 'test-local'));
    http.expectOne('/api/auth/csrf').flush(null, { status: 204, statusText: 'No Content' });
    const login = http.expectOne({ method: 'POST', url: '/api/auth/login' });
    expect(login.request.detectContentTypeHeader()).toContain('application/x-www-form-urlencoded');
    expect(login.request.headers.get('X-XSRF-TOKEN')).toBe('test-xsrf');
    expect(login.request.body.get('username')).toBe(profile.username);
    login.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/auth/csrf').flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/auth/me').flush(profile);
    await expect(result).resolves.toEqual(profile);
  });

  it('n’envoie pas le jeton à une origine externe', async () => {
    const url = 'https://exemple.test/api/auth/logout';
    const request = firstValueFrom(injector.get(HttpClient).post(url, null));
    const external = http.expectOne(url);
    expect(external.request.headers.has('X-XSRF-TOKEN')).toBe(false);
    external.flush(null, { status: 204, statusText: 'No Content' });
    await request;
  });

  it('ne redirige pas lors d’un rejet d’identifiants sur le point de connexion', async () => {
    const result = firstValueFrom(auth.login(profile.username, 'invalide'));
    const rejected = expect(result).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    http.expectOne('/api/auth/csrf').flush(null);
    http.expectOne('/api/auth/login').flush({ code: 'INVALID_CREDENTIALS' }, { status: 401, statusText: 'Unauthorized' });
    await rejected;
    expect(navigate).not.toHaveBeenCalled();
  });

  it('propage le quota de connexion sans nouvelle tentative ni redirection', async () => {
    const result = expect(firstValueFrom(auth.login(profile.username, 'synthétique')))
      .rejects.toMatchObject({ status: 429, code: 'LOGIN_THROTTLED' });
    http.expectOne('/api/auth/csrf').flush(null);
    http.expectOne('/api/auth/login').flush({ code: 'LOGIN_THROTTLED' }, {
      status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '30' },
    });
    await result;
    http.expectNone('/api/auth/login');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('préserve l’identité lors d’une indisponibilité réseau', async () => {
    await authenticate();
    const lost = firstValueFrom(auth.restore());
    http.expectOne('/api/auth/me').error(new Event('error') as ProgressEvent);
    await expect(lost).resolves.toEqual(profile);
    expect(auth.authStatus()).toBe('error');
    expect(auth.currentUser()).toEqual(profile);
  });

  it('différencie la session expirée et les refus 403', async () => {
    await authenticate();
    const api = injector.get(ApiService);
    for (const code of ['ACCESS_DENIED', 'CSRF_REJECTED']) {
      const result = expect(firstValueFrom(api.get('/orders'))).rejects.toMatchObject({ status: 403, code });
      http.expectOne('/api/orders').flush({ code }, { status: 403, statusText: 'Forbidden' });
      await result;
      expect(auth.currentUser()).toEqual(profile);
      expect(navigate).not.toHaveBeenCalled();
    }
    const result = expect(firstValueFrom(api.get('/orders'))).rejects.toMatchObject({ status: 401 });
    http.expectOne('/api/orders').flush({}, { status: 401, statusText: 'Unauthorized' });
    await result;
    expect(auth.authStatus()).toBe('anonymous');
    expect(navigate).toHaveBeenCalledWith(['/connexion'], {
      queryParams: { retour: '/commandes/42', expiree: 1 }, replaceUrl: true,
    });
  });

  it('ne vide la session locale qu’après une déconnexion confirmée', async () => {
    await authenticate();
    for (const status of [403, 204]) {
      const logout = firstValueFrom(auth.logout());
      const outcome = status === 403 ? expect(logout).rejects.toMatchObject({ status }) : expect(logout).resolves.toBeNull();
      http.expectOne('/api/auth/csrf').flush(null);
      const request = http.expectOne({ method: 'POST', url: '/api/auth/logout' });
      expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('test-xsrf');
      request.flush(null, { status, statusText: 'Test' });
      await outcome;
      expect(auth.isAuthenticated()).toBe(status === 403);
    }
  });

  it('attend la restauration dans authGuard et protège les permissions même après connexion', async () => {
    const target = { url: '/statistiques' } as RouterStateSnapshot;
    const route = { data: { permission: 'statistics.read' } } as unknown as ActivatedRouteSnapshot;
    const authResult = runInInjectionContext(injector, () => resolveGuard(authGuard(route, target)));
    const permissionResult = runInInjectionContext(injector, () =>
      resolveGuard(permissionGuard(route, target)));
    http.expectOne('/api/auth/me').flush(profile);
    await expect(authResult).resolves.toBe(true);
    expect((await permissionResult)?.toString()).toBe('/acces-refuse');

    const permissions = injector.get(PermissionService);
    expect(permissions.hasRole('OPERATOR')).toBe(true);
    expect(permissions.hasAnyRole(['MANAGER', 'OPERATOR'])).toBe(true);
    expect(permissions.canAll(['dashboard.view', 'orders.operate'])).toBe(true);
    expect(permissions.can('finance.read')).toBe(false);
  });

  it('redirige un utilisateur anonyme et empêche le retour invité d’un utilisateur connecté', async () => {
    const target = { url: '/commandes/42' } as RouterStateSnapshot;
    const route = { queryParamMap: convertToParamMap({ retour: '/statistiques' }) } as ActivatedRouteSnapshot;
    const authResult = runInInjectionContext(injector, () => resolveGuard(authGuard(route, target)));
    http.expectOne('/api/auth/me').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect((await authResult)?.toString()).toBe('/connexion?retour=%2Fcommandes%2F42');

    await authenticate();
    const guest = runInInjectionContext(injector, () =>
      resolveGuard(guestGuard(route, target)));
    expect((await guest)?.toString()).toBe('/dashboard');
  });
});

describe('destination après authentification', () => {
  it.each(['https://exemple.test', '//exemple.test', '/%2fexemple.test', '/commandes;section=1',
    '/commandes/..', '/commandes/(autre:route)', '/connexion', '/commandes?param=%ZZ'])(
    'rejette %s',
    candidate => expect(authorizedReturnUrl(candidate, 'OPERATOR')).toBe('/dashboard'),
  );
  it('distingue routes en lecture, détails et actions en écriture', () => {
    expect(authorizedReturnUrl('/commandes/42?filtre=actif', 'OPERATOR')).toBe('/commandes/42?filtre=actif');
    expect(authorizedReturnUrl('/commandes/nouvelle', 'OPERATOR')).toBe('/dashboard');
    expect(authorizedReturnUrl('/commandes/42/modifier', 'MANAGER')).toBe('/commandes/42/modifier');
    expect(authorizedReturnUrl('/commandes/42', 'USER')).toBe('/dashboard');
  });
});
