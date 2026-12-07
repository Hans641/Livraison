import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild, type TemplateRef } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CalendarClock, Eye, Package, Pencil, UserCheck, Users } from 'lucide-angular';
import { debounceTime, map, switchMap } from 'rxjs';
import type { Client, ClientSearch } from '../../core/models/api.models';
import { PermissionService } from '../../core/permissions/permission.service';
import { ClientsApi } from '../../core/services/clients.api';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { Button } from '../../shared/components/ui/button/button';
import { DataTable, type TableCell, type TableColumn, type TableSort } from '../../shared/components/ui/data-table/data-table';
import { Alert } from '../../shared/components/ui/feedback/feedback';
import { FilterBar } from '../../shared/components/ui/filter-bar/filter-bar';
import { FormField, NativeControl, SearchInput } from '../../shared/components/ui/forms/form-field';
import { DropdownMenu } from '../../shared/components/ui/overlays/dropdown-menu';
import { Pagination } from '../../shared/components/ui/pagination/pagination';
import { StatCard } from '../../shared/components/ui/stat-card/stat-card';
import { loadOrderData } from '../commandes/order-loading';
import { formatDate } from '../commandes/order-view';
import { initials } from './client-view';

@Component({
  imports: [RouterLink, ReactiveFormsModule, PageHeading, Button, DataTable, Alert, FilterBar,
    FormField, NativeControl, SearchInput, DropdownMenu, Pagination, StatCard],
  styleUrl: './clients.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="client-page ui-stack">
      <app-page-heading title="Clients" description="Retrouvez les coordonnées de vos clients et leurs commandes.">
        <div page-actions class="ui-cluster">
          <button uiButton variant="outline" (click)="refresh()">Actualiser</button>
          @if (permissions.can('clients.manage')) {
            <a routerLink="/clients/nouveau" class="ui-button" data-variant="primary">Nouveau client</a>
          }
        </div>
      </app-page-heading>
      <section class="client-stats" aria-label="Statistiques des clients">
        @for (card of cards; track card.key) {
          <ui-stat-card [label]="card.label" [icon]="card.icon" [loading]="summary()?.loading ?? true"
            [value]="summary()?.data?.[card.key] ?? null" />
        }
      </section>
      @if (summary()?.error) { <ui-alert title="Statistiques indisponibles" tone="warning">Actualisez la page pour réessayer.</ui-alert> }
      <section class="surface client-table">
        <div class="client-card ui-stack">
          <h2 class="ui-section-title">Répertoire clients</h2>
          <ui-filter-bar disclosureId="filtres-clients">
            <ui-search filter-search><input uiSearchInput type="search" aria-label="Rechercher un client"
              placeholder="Nom, téléphone ou e-mail" maxlength="255" [formControl]="search" /></ui-search>
            <div filter-controls class="ui-cluster client-filters">

              <ui-form-field controlId="client-orders-filter" label="Commandes">
                <select uiInput [value]="filterValue(query().withOrders)" (change)="filter('withOrders', $event)">
                  <option value="">Tous</option><option value="true">Avec commandes</option><option value="false">Sans commande</option>
                </select>
              </ui-form-field>
              <ui-form-field controlId="client-email-filter" label="Adresse électronique">
                <select uiInput [value]="filterValue(query().withEmail)" (change)="filter('withEmail', $event)">
                  <option value="">Toutes</option><option value="true">Renseignée</option><option value="false">Non renseignée</option>
                </select>
              </ui-form-field>
              @if (query().recherche || query().withOrders !== undefined || query().withEmail !== undefined) {
                <button uiButton variant="ghost" (click)="reset()">Réinitialiser</button>
              }
            </div>
          </ui-filter-bar>
        </div>
        <ng-template #identity let-client>
          <a [routerLink]="['/clients', client.id]" class="client-link ui-cluster">
            <span class="client-avatar" aria-hidden="true">{{ initials(client.nom) }}</span>{{ client.nom }}
          </a>
        </ng-template>
        <ng-template #actions let-client>
          <ui-dropdown-menu [label]="'Actions pour ' + client.nom" [items]="menu()" [iconOnly]="true"
            (selected)="open(client.id, $event)" />
        </ng-template>
        <ui-data-table label="Liste des clients" [columns]="columns()" [rows]="result()?.data?.content ?? []"
          [rowKey]="rowKey" [loading]="result()?.loading ?? true" [error]="result()?.error?.message ?? null"
          [emptyLabel]="query().recherche || query().withOrders !== undefined || query().withEmail !== undefined ? 'Aucun client pour ces critères' : 'Aucun client enregistré'"
          [sort]="query().sort" (sortChange)="sort($event)" (retry)="refresh()" />
        @if (result()?.data; as page) {
          <div class="client-card"><ui-pagination [pageIndex]="page.number" [pageSize]="page.size" [totalItems]="page.totalElements"
            [pageSizes]="sizes" (pageChange)="update({ page: $event })" (pageSizeChange)="update({ page: 0, size: $event })" /></div>
        }
      </section>
    </div>
  `,
})
export class ClientList {
  private readonly api = inject(ClientsApi);
  private readonly router = inject(Router);
  protected readonly permissions = inject(PermissionService);
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly query = signal<ClientSearch & { page: number; size: number; sort: TableSort }>({
    page: 0, size: 10, sort: { key: 'nom', direction: 'asc' },
  });
  private readonly version = signal(0);
  protected readonly result = toSignal(toObservable(computed(() => ({ query: this.query(), version: this.version() }))).pipe(
    switchMap(({ query: { page, size, sort, ...criteria } }) =>
      loadOrderData(this.api.search(criteria, { page, size, sort: [sort.key + ',' + sort.direction] }))),
  ));
  protected readonly summary = toSignal(toObservable(this.version).pipe(switchMap(() => loadOrderData(this.api.summary()))));
  protected readonly cards = [
    { key: 'clients', label: 'Total clients', icon: Users },
    { key: 'withOrders', label: 'Clients avec commandes', icon: UserCheck },
    { key: 'recentClients', label: 'Ont commandé sous 30 jours', icon: CalendarClock },
    { key: 'orders', label: 'Commandes associées', icon: Package },
  ] as const;
  protected readonly sizes = [10, 20, 50];
  protected readonly initials = initials;
  protected readonly rowKey = (client: Client) => client.id;
  private readonly identity = viewChild<TemplateRef<TableCell<Client>>>('identity');
  private readonly actions = viewChild<TemplateRef<TableCell<Client>>>('actions');
  protected readonly menu = computed(() => [
    { id: 'detail', label: 'Consulter la fiche', icon: Eye },
    ...(this.permissions.can('clients.manage') ? [{ id: 'edit', label: 'Modifier le client', icon: Pencil }] : []),
  ]);
  protected readonly columns = computed<readonly TableColumn<Client>[]>(() => [
    { key: 'nom', label: 'Client', template: this.identity(), sortable: true },
    { key: 'telephone', label: 'Téléphone', value: client => client.telephone },
    { key: 'email', label: 'Adresse électronique', value: client => client.email ?? '—' },
    { key: 'count', label: 'Commandes', numeric: true, value: client => client.orderCount ?? null },
    { key: 'last', label: 'Dernière commande', value: client => formatDate(client.lastOrder) },
    { key: 'actions', label: 'Actions', template: this.actions() },
  ]);

  constructor() {
    this.search.valueChanges.pipe(map(value => value.trim()), debounceTime(350), takeUntilDestroyed())
      .subscribe(recherche => {
        if (this.search.value.trim() === recherche && recherche !== (this.query().recherche ?? '')) this.update({ recherche: recherche || undefined, page: 0 });
      });
  }

  protected update(change: Partial<ReturnType<typeof this.query>>): void {
    this.query.update(query => ({ ...query, ...change }));
  }
  protected sort(sort: TableSort): void { this.update({ sort, page: 0 }); }
  protected filterValue(value: boolean | undefined): string { return value === undefined ? '' : String(value); }
  protected filter(key: 'withOrders' | 'withEmail', event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) return;
    const value = event.target.value;
    this.update({ [key]: value === '' ? undefined : value === 'true', page: 0 });
  }
  protected refresh(): void { this.version.update(value => value + 1); }
  protected reset(): void {
    this.search.setValue('', { emitEvent: false });
    this.update({ recherche: undefined, withOrders: undefined, withEmail: undefined, page: 0 });
  }
  protected open(id: number, action: string): void {
    void this.router.navigate(action === 'edit' ? ['/clients', id, 'modifier'] : ['/clients', id]);
  }
}
