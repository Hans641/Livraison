import { ChangeDetectionStrategy, Component, computed, effect, inject, viewChild, type TemplateRef } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Bike, CircleCheck, CirclePause, Eye, Pencil, RefreshCw, Truck } from 'lucide-angular';
import { BehaviorSubject, combineLatest, debounceTime, switchMap } from 'rxjs';
import type { Deliverer, DelivererStatus } from '../../core/models/api.models';
import { PermissionService } from '../../core/permissions/permission.service';
import { DeliverersApi } from '../../core/services/deliverers.api';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { Button } from '../../shared/components/ui/button/button';
import { DataTable, type TableCell, type TableColumn, type TableSort } from '../../shared/components/ui/data-table/data-table';
import { Alert } from '../../shared/components/ui/feedback/feedback';
import { FilterBar } from '../../shared/components/ui/filter-bar/filter-bar';
import { FormField, NativeControl, SearchInput } from '../../shared/components/ui/forms/form-field';
import { DropdownMenu, type MenuItem } from '../../shared/components/ui/overlays/dropdown-menu';
import { Pagination } from '../../shared/components/ui/pagination/pagination';
import { StatCard } from '../../shared/components/ui/stat-card/stat-card';
import { delivererBadges, StatusBadge } from '../../shared/components/ui/status-badge/status-badge';
import { loadOrderData } from '../commandes/order-loading';
import { delivererParams, parseDelivererQuery, sizes, sortFields, statuses, type DelivererQuery } from './deliverer-view';

@Component({
  imports: [RouterLink, PageHeading, Button, DataTable, Alert, FilterBar, FormField, NativeControl, SearchInput,
    Pagination, StatCard, StatusBadge, ReactiveFormsModule, DropdownMenu],
  templateUrl: './deliverer-list.html',
  styleUrl: './deliverers.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DelivererList {
  private readonly api = inject(DeliverersApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly permissions = inject(PermissionService);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly refreshes = new BehaviorSubject(0);
  protected readonly query = computed(() => parseDelivererQuery(this.params()));
  protected readonly context = computed(() => delivererParams(this.query()));
  protected readonly state = toSignal(combineLatest([toObservable(this.query), this.refreshes]).pipe(
    switchMap(([{ sort, direction, ...params }]) => loadOrderData(this.api.list({ ...params, sort: [sort + ',' + direction] }))),
  ), { initialValue: { loading: true, data: undefined, error: undefined } });
  protected readonly summary = toSignal(this.refreshes.pipe(switchMap(() => loadOrderData(this.api.summary()))),
    { initialValue: { loading: true, data: undefined, error: undefined } });
  protected readonly cards = [
    { key: 'total', label: 'Total livreurs', icon: Bike },
    { key: 'available', label: 'Disponibles', icon: CircleCheck },
    { key: 'delivering', label: 'En livraison', icon: Truck },
    { key: 'unavailable', label: 'Indisponibles ou en pause', icon: CirclePause },
  ] as const;
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly filters = new FormGroup({
    statut: new FormControl<DelivererStatus | ''>('', { nonNullable: true }),
    zone: new FormControl('', { nonNullable: true }), vehicule: new FormControl('', { nonNullable: true }),
  });
  protected readonly badges = delivererBadges;
  protected initials(name: string): string { return name.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toLocaleUpperCase(); }
  protected badgeFor(status: DelivererStatus) { return delivererBadges[status]; }
  protected readonly statuses = statuses;
  protected readonly sizes = sizes;
  protected readonly menu = computed<readonly MenuItem[]>(() => [
    { id: 'detail', label: 'Consulter la fiche', icon: Eye },
    ...(this.permissions.can('deliverers.manage') ? [{ id: 'edit', label: 'Modifier le livreur', icon: Pencil }] : []),
  ]);
  protected readonly refreshIcon = RefreshCw;
  protected readonly identify = (row: Deliverer) => row.id;
  private readonly identity = viewChild<TemplateRef<TableCell<Deliverer>>>('identity');
  private readonly badge = viewChild<TemplateRef<TableCell<Deliverer>>>('badge');
  private readonly actions = viewChild<TemplateRef<TableCell<Deliverer>>>('actions');
  protected readonly columns = computed<readonly TableColumn<Deliverer>[]>(() => [
    { key: 'nom', label: 'Livreur', sortable: true, template: this.identity() },
    { key: 'vehicule', label: 'Véhicule', sortable: true, value: courier => courier.vehicule },
    { key: 'zoneActivite', label: 'Zone', sortable: true, value: courier => courier.zoneActivite },
    { key: 'statut', label: 'Disponibilité', sortable: true, template: this.badge() },
    { key: 'capaciteMaximale', label: 'Capacité (kg)', numeric: true, sortable: true, value: courier => courier.capaciteMaximale },
    { key: 'chargeActuelle', label: 'Commandes actives', numeric: true, value: courier => courier.chargeActuelle },
    { key: 'actions', label: 'Actions', template: this.actions() },
  ]);
  constructor() {
    effect(() => {
      const { recherche, statut, zone, vehicule } = this.query();
      this.search.setValue(recherche ?? '', { emitEvent: false });
      this.filters.setValue({ statut: statut ?? '', zone: zone ?? '', vehicule: vehicule ?? '' }, { emitEvent: false });
    });
    effect(() => {
      const page = this.state().data;
      if (page && page.content.length === 0 && page.number > 0 && page.number >= page.totalPages) {
        this.update({ page: Math.max(0, page.totalPages - 1) }, true);
      }
    });
    this.search.valueChanges.pipe(debounceTime(350), takeUntilDestroyed()).subscribe(value => {
      if (value === this.search.value && value.trim() !== (this.query().recherche ?? '')) this.update({ recherche: value.trim() || undefined, page: 0 }, true);
    });
  }

  protected open(id: number, action: string): void {
    const path = action === 'edit' ? ['/livreurs', id, 'modifier'] : ['/livreurs', id];
    void this.router.navigate(path, { queryParams: this.context() });
  }
  protected refresh(): void { this.refreshes.next(this.refreshes.value + 1); }
  protected reset(): void { this.update({ recherche: undefined, statut: undefined, zone: undefined, vehicule: undefined, page: 0 }); }
  protected apply(): void {
    const { statut, zone, vehicule } = this.filters.getRawValue();
    this.update({ statut: statut || undefined, zone: zone.trim() || undefined, vehicule: vehicule.trim() || undefined, page: 0 });
  }
  protected update(params: Partial<DelivererQuery>, replaceUrl = false): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: delivererParams({ ...this.query(), ...params }), replaceUrl });
  }
  protected sort(sort: TableSort): void {
    const field = sortFields.find(key => key === sort.key);
    if (field) this.update({ sort: field, direction: sort.direction, page: 0 });
  }
}
