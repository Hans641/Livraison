import '@angular/compiler';
import { PlatformLocation } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector, DOCUMENT, Injector, PendingTasks, PLATFORM_ID, ɵINJECTOR_SCOPE, type EnvironmentInjector } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { expect, it } from 'vitest';
import { ApiService } from '../http/api.service';
import { OrdersApi } from './orders.api';

it('encode les paramètres Spring et consomme les ressources de lecture dédiées', async () => {
  const injector = createEnvironmentInjector([
    provideHttpClient(), provideHttpClientTesting(), ApiService, OrdersApi,
    { provide: ɵINJECTOR_SCOPE, useValue: "root" },
    { provide: PLATFORM_ID, useValue: "browser" },
    { provide: DOCUMENT, useValue: { cookie: '' } },
    { provide: PlatformLocation, useValue: { href: 'http://127.0.0.1:4200/app/' } },
    { provide: PendingTasks, useValue: { add: () => () => {} } },
  ], Injector.NULL as EnvironmentInjector);

  try {
    const http = injector.get(HttpTestingController);
    const api = injector.get(OrdersApi);
    const listing = firstValueFrom(api.list({
      reference: 'EXP-1', status: 'CREEE', priority: 'URGENTE', page: 0, size: 20, sort: ['numero,asc'],
    }));
    const request = http.expectOne(({ url, method }) => url === '/api/orders' && method === 'GET');
    expect(request.request.params.toString()).toBe('reference=EXP-1&status=CREEE&priority=URGENTE&page=0&size=20&sort=numero,asc');
    request.flush({ content: [], totalElements: 0, number: 0 });
    await expect(listing).resolves.toMatchObject({ totalElements: 0 });

    const summary = firstValueFrom(api.summary());
    http.expectOne({ method: 'GET', url: '/api/orders/summary' }).flush({ total: 2, pending: 1, inProgress: 1, delivered: 0 });
    await expect(summary).resolves.toMatchObject({ total: 2 });

    const detail = firstValueFrom(api.get(42));
    http.expectOne({ method: 'GET', url: '/api/orders/42' }).flush({ id: 42, statut: 'CREEE' });
    await expect(detail).resolves.toMatchObject({ id: 42 });
    http.verify();
  } finally {
    injector.destroy();
  }
});
