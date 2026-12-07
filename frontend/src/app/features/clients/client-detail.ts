import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild, type TemplateRef } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, distinctUntilChanged, firstValueFrom, map, switchMap } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import type { Order, OrderStatus } from '../../core/models/api.models';
import { PermissionService } from '../../core/permissions/permission.service';
import { ClientsApi } from '../../core/services/clients.api';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { Button } from '../../shared/components/ui/button/button';
import { DataTable, type TableCell, type TableColumn, type TableSort } from '../../shared/components/ui/data-table/data-table';
import { Alert, ErrorState, Skeleton } from '../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl } from '../../shared/components/ui/forms/form-field';
import { ConfirmDialog } from '../../shared/components/ui/overlays/confirm-dialog';
import { ToastService } from '../../shared/components/ui/overlays/toast';
import { Pagination } from '../../shared/components/ui/pagination/pagination';
import { orderBadges } from '../../shared/components/ui/status-badge/status-badge';
import { DeliveryIncidents } from '../suivi/components/delivery-incidents';
import { OrderStatusBadge } from '../commandes/components/order-status';
import { loadOrderData } from '../commandes/order-loading';
import { formatAmount, formatDate, orderStatuses, parseDate } from '../commandes/order-view';
import { clientCounts, initials } from './client-view';

@Component({
  imports: [RouterLink, DeliveryIncidents, ReactiveFormsModule, PageHeading, Button, DataTable, Pagination, Alert, ErrorState, Skeleton,
    ConfirmDialog, FormField, NativeControl, OrderStatusBadge],
  styleUrl: './clients.css',
  templateUrl: './client-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClientDetail {
  private readonly api = inject(ClientsApi);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  protected readonly permissions = inject(PermissionService);
  private readonly id = inject(ActivatedRoute).paramMap.pipe(map(params => Number(params.get('id'))), distinctUntilChanged());
  private readonly revision = signal(0);
  protected readonly state = toSignal(combineLatest([this.id, toObservable(this.revision)]).pipe(
    switchMap(([id]) => loadOrderData(this.api.get(id))),
  ));
  protected readonly metrics = toSignal(combineLatest([this.id, toObservable(this.revision)]).pipe(
    switchMap(([id]) => loadOrderData(this.api.metrics(id))),
  ));
  protected readonly history = new FormGroup({
    status: new FormControl<OrderStatus | ''>('', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
  });
  protected readonly query = signal<{ status?: OrderStatus; from?: string; to?: string; page: number; sort: TableSort }>({
    page: 0, sort: { key: 'dateCreation', direction: 'desc' },
  });
  protected readonly orders = toSignal(combineLatest([this.id, toObservable(this.revision), toObservable(this.query)]).pipe(
    switchMap(([id, , { sort, ...params }]) => loadOrderData(this.api.orders(id, {
      ...params, size: 10, sort: [sort.key + ',' + sort.direction],
    }))),
  ));
  protected readonly initials = initials;
  protected readonly date = formatDate;
  protected readonly amount = formatAmount;
  protected readonly counts = clientCounts;
  protected readonly statuses = orderStatuses;
  protected readonly labels = orderBadges;
  protected readonly invalidPeriod = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  private readonly confirmation = viewChild(ConfirmDialog);
  private readonly reference = viewChild<TemplateRef<TableCell<Order>>>('reference');
  private readonly status = viewChild<TemplateRef<TableCell<Order>>>('status');
  protected readonly rowKey = (order: Order) => order.id;
  protected readonly columns = computed<readonly TableColumn<Order>[]>(() => [
    { key: 'numero', label: 'Référence', sortable: true, template: this.reference() },
    { key: 'dateCreation', label: 'Création', sortable: true, value: row => formatDate(row.dateCreation) },
    { key: 'destination', label: 'Destination', value: row => row.adresseLivraison },
    { key: 'livreur', label: 'Livreur', value: row => row.nomLivreur ?? '—' },
    { key: 'statut', label: 'Statut', sortable: true, template: this.status() },
    ...(this.permissions.can('finance.read') ? [{ key: 'prix', label: 'Montant', numeric: true, value: (row: Order) => formatAmount(row.prix) }] : []),
  ]);
  protected readonly distribution = computed(() => {
    const values = this.metrics()?.data?.byStatus ?? {};
    const entries = orderStatuses.map(status => ({ status, count: values[status] ?? 0 })).filter(item => item.count > 0);
    return { entries, maximum: Math.max(1, ...entries.map(item => item.count)) };
  });

  protected refresh(): void { this.revision.update(value => value + 1); }
  protected page(page: number): void { this.query.update(query => ({ ...query, page })); }
  protected sort(sort: TableSort): void { this.query.update(query => ({ ...query, sort, page: 0 })); }
  protected apply(): void {
    const data = this.history.getRawValue();
    const from = parseDate(data.from), to = parseDate(data.to);
    const invalid = Boolean(data.from && !from || data.to && !to || from && to && from > to);
    this.invalidPeriod.set(invalid);
    if (!invalid) this.query.update(query => ({ ...query, status: data.status || undefined, from, to, page: 0 }));
  }
  protected reset(): void { this.history.reset(); this.apply(); }
  protected requestDelete(): void {
    if (!this.busy() && this.permissions.can('clients.manage')) this.confirmation()?.open();
  }
  protected async remove(confirmed: boolean): Promise<void> {
    const client = this.state()?.data;
    if (!confirmed || !client || this.busy() || !this.permissions.can('clients.manage')) return;
    this.busy.set(true);
    this.problem.set('');
    try {
      await firstValueFrom(this.api.delete(client.id));
      this.toasts.show({ title: 'Client supprimé', tone: 'success' });
      await this.router.navigate(['/clients']);
    } catch (error) {
      this.problem.set(error instanceof ApiError ? error.message : 'La suppression a échoué.');
      if (error instanceof ApiError && [404, 409].includes(error.status)) this.refresh();
    } finally { this.busy.set(false); }
  }
}
