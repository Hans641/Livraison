import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild, type TemplateRef } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AlertCircle, CheckCircle2, ClipboardList, Eye, Package } from 'lucide-angular';
import { debounceTime, map, switchMap } from 'rxjs';
import type { Incident, IncidentSearch, IncidentType } from '../../core/models/api.models';
import { PermissionService } from '../../core/permissions/permission.service';
import { IncidentsApi } from '../../core/services/incidents.api';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { Button } from '../../shared/components/ui/button/button';
import { DataTable, type TableCell, type TableColumn, type TableSort } from '../../shared/components/ui/data-table/data-table';
import { Alert } from '../../shared/components/ui/feedback/feedback';
import { FilterBar } from '../../shared/components/ui/filter-bar/filter-bar';
import { FormField, NativeControl, SearchInput } from '../../shared/components/ui/forms/form-field';
import { DropdownMenu } from '../../shared/components/ui/overlays/dropdown-menu';
import { Pagination } from '../../shared/components/ui/pagination/pagination';
import { StatCard } from '../../shared/components/ui/stat-card/stat-card';
import { StatusBadge } from '../../shared/components/ui/status-badge/status-badge';
import { loadOrderData } from '../commandes/order-loading';
import { formatDate, parseDate } from '../commandes/order-view';
import { incidentLabels, incidentStatus, incidentTypes, validId } from './incident-view';

@Component({
  imports: [RouterLink, ReactiveFormsModule, PageHeading, Button, DataTable, Alert, FilterBar,
    FormField, NativeControl, SearchInput, Pagination, StatCard, StatusBadge, DropdownMenu],
  templateUrl: './incident-list.html',
  styleUrl: './incidents.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IncidentList {
  private readonly api = inject(IncidentsApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly permissions = inject(PermissionService);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly scope = computed(() => {
    const params = this.params();
    return { orderId: validId(params.get('orderId')), clientId: validId(params.get('clientId')), delivererId: validId(params.get('delivererId')) };
  });
  protected readonly reference = new FormControl('', { nonNullable: true });
  protected readonly filters = new FormGroup({
    type: new FormControl<IncidentType | ''>('', { nonNullable: true }),
    resolved: new FormControl(this.params().get('open') === '1' ? 'false' : '', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }), to: new FormControl('', { nonNullable: true }),
  });
  protected readonly query = signal<IncidentSearch & { page: number; size: number; sort: TableSort }>({
    resolved: this.params().get('open') === '1' ? false : undefined,
    page: 0, size: 10, sort: { key: 'date', direction: 'desc' },
  });
  private readonly revision = signal(0);
  protected readonly result = toSignal(toObservable(computed(() => ({
    query: this.query(), scope: this.scope(), revision: this.revision(),
  }))).pipe(switchMap(({ query: { page, size, sort, ...criteria }, scope }) =>
    loadOrderData(this.api.search({ ...criteria, ...scope }, { page, size, sort: [sort.key + ',' + sort.direction] })))));
  protected readonly summary = toSignal(toObservable(this.revision).pipe(switchMap(() => loadOrderData(this.api.summary()))));
  protected readonly cards = [
    { key: 'total', label: 'Incidents signalés', icon: ClipboardList },
    { key: 'open', label: 'Ouverts', icon: AlertCircle },
    { key: 'resolved', label: 'Résolus', icon: CheckCircle2 },
    { key: 'affectedOrders', label: 'Commandes concernées', icon: Package },
  ] as const;
  protected readonly distribution = computed(() => {
    const counts = this.summary()?.data?.byType ?? {};
    const entries = incidentTypes.map(type => ({ label: incidentLabels[type], count: counts[type] ?? 0 }));
    return { entries, maximum: Math.max(1, ...entries.map(item => item.count)) };
  });
  protected readonly statuses = incidentStatus;
  protected readonly labels = incidentLabels;
  protected readonly types = incidentTypes;
  protected readonly pageSizes = [10, 20, 50];
  protected readonly invalidPeriod = signal(false);
  protected readonly rowKey = (incident: Incident) => incident.id;
  private readonly identifier = viewChild<TemplateRef<TableCell<Incident>>>('identifier');
  protected readonly menu = [
    { id: 'detail', label: 'Consulter l’incident', icon: Eye },
    { id: 'order', label: 'Ouvrir la commande', icon: Package },
  ];
  private readonly actions = viewChild<TemplateRef<TableCell<Incident>>>('actions');
  private readonly status = viewChild<TemplateRef<TableCell<Incident>>>('status');
  protected readonly columns = computed<readonly TableColumn<Incident>[]>(() => [
    { key: 'id', label: 'Incident', sortable: true, template: this.identifier() },
    { key: 'type', label: 'Catégorie', sortable: true, value: incident => incidentLabels[incident.type] },
    { key: 'description', label: 'Description', value: incident => incident.description ? incident.description.slice(0, 95) + (incident.description.length > 95 ? '…' : '') : '—' },
    { key: 'commande', label: 'Commande', value: incident => incident.numeroCommande },
    { key: 'livreur', label: 'Livreur', value: incident => incident.nomLivreur ?? '—' },
    { key: 'resolution', label: 'Traitement', template: this.status() },
    { key: 'date', label: 'Signalé le', sortable: true, value: incident => formatDate(incident.date, true) },
    { key: 'actions', label: 'Actions', template: this.actions() },
  ]);

  constructor() {
    this.reference.valueChanges.pipe(map(value => value.trim()), debounceTime(350), takeUntilDestroyed())
      .subscribe(value => {
        if (value === this.reference.value.trim() && value !== (this.query().reference ?? '')) {
          this.update({ reference: value || undefined, page: 0 });
        }
      });
  }

  protected update(change: Partial<ReturnType<typeof this.query>>): void {
    this.query.update(query => ({ ...query, ...change }));
  }
  protected open(item: Incident, action: string): void {
    void this.router.navigate(action === 'order' ? ['/commandes', item.commandeId] : ['/incidents', item.id]);
  }
  protected refresh(): void { this.revision.update(value => value + 1); }
  protected apply(): void {
    const values = this.filters.getRawValue();
    const from = parseDate(values.from), to = parseDate(values.to);
    const invalid = Boolean(values.from && !from || values.to && !to || from && to && from > to);
    this.invalidPeriod.set(invalid);
    if (!invalid) this.update({ type: values.type || undefined, resolved: values.resolved === '' ? undefined : values.resolved === 'true', from, to, page: 0 });
  }
  protected reset(): void {
    this.reference.reset('', { emitEvent: false });
    this.filters.reset({ type: '', resolved: '', from: '', to: '' });
    this.apply();
    this.update({ reference: undefined });
    void this.router.navigate(['/incidents']);
  }
}
