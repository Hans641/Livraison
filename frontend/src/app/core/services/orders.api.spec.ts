import '@angular/compiler';
import { PlatformLocation } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector, DOCUMENT, Injector, PendingTasks, PLATFORM_ID, ɵINJECTOR_SCOPE, type EnvironmentInjector } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { expect, it } from 'vitest';
import { ApiService } from '../http/api.service';
import { OrdersApi } from './orders.api';

it('encode les paramètres Spring et respecte les contrats des ressources de commande', async () => {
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
    const pricing = { distance: 10, poids: 2, volume: 1, priorite: 'NORMALE' } as const;
    const estimate = firstValueFrom(api.estimate(pricing));
    const estimateCall = http.expectOne({ method: 'POST', url: '/api/orders/estimate' });
    expect(estimateCall.request.body).toEqual(pricing);
    estimateCall.flush({ estimation: 500 });
    await expect(estimate).resolves.toEqual({ estimation: 500 });

    const fields = { ...pricing, adresseEnlevement: 'Dépôt A', adresseLivraison: 'Dépôt B', zone: 'Nord', datePrevue: '2032-10-12T13:45' };
    const create = firstValueFrom(api.create({ ...fields, clientId: 7 }));
    const createCall = http.expectOne({ method: 'POST', url: '/api/orders' });
    expect(createCall.request.body).toEqual({ ...fields, clientId: 7 });
    createCall.flush({ id: 42 }, { status: 201, statusText: 'Created' });
    await expect(create).resolves.toMatchObject({ id: 42 });

    const update = firstValueFrom(api.update(42, fields));
    const updateCall = http.expectOne({ method: 'PUT', url: '/api/orders/42' });
    expect(updateCall.request.body).toEqual(fields);
    updateCall.flush({ id: 42, ...fields });
    await expect(update).resolves.toMatchObject({ id: 42, adresseLivraison: 'Dépôt B' });
    const candidates = firstValueFrom(api.assignmentCandidates(42, { recherche: 'Cyclo', page: 1, size: 5 }));
    const candidatesCall = http.expectOne(({ url }) => url === '/api/orders/42/assignment-candidates');
    expect(candidatesCall.request.params.get('recherche')).toBe('Cyclo');
    expect(candidatesCall.request.params.get('page')).toBe('1');
    candidatesCall.flush({ content: [{ id: 9, nom: 'Cyclo' }], totalElements: 6 });
    await expect(candidates).resolves.toMatchObject({ content: [{ id: 9 }] });

    const assigned = firstValueFrom(api.assign(42, 9));
    const assignment = http.expectOne({ method: 'POST', url: '/api/orders/42/assign' });
    expect(assignment.request.body).toEqual({ livreurId: 9 });
    assignment.flush({ id: 42, statut: 'ASSIGNEE' });
    await expect(assigned).resolves.toMatchObject({ statut: 'ASSIGNEE' });
    http.verify();
  } finally {
    injector.destroy();
  }
});
