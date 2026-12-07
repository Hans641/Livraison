import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, combineLatest, distinctUntilChanged, firstValueFrom, map, of, switchMap } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import type { Order, OrderStatus } from '../../core/models/api.models';
import { PermissionService } from '../../core/permissions/permission.service';
import { DeliverersApi } from '../../core/services/deliverers.api';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { Button } from '../../shared/components/ui/button/button';
import { DataTable, type TableCell, type TableColumn } from '../../shared/components/ui/data-table/data-table';
import { Alert, ErrorState, Skeleton } from '../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl } from '../../shared/components/ui/forms/form-field';
import { ConfirmDialog } from '../../shared/components/ui/overlays/confirm-dialog';
import { ToastService } from '../../shared/components/ui/overlays/toast';
import { Pagination } from '../../shared/components/ui/pagination/pagination';
import { delivererBadges, orderBadges, StatusBadge } from '../../shared/components/ui/status-badge/status-badge';
import { Tabs } from '../../shared/components/ui/tabs/tabs';
import { DeliveryIncidents } from '../suivi/components/delivery-incidents';
import { OrderStatusBadge } from '../commandes/components/order-status';
import { loadOrderData } from '../commandes/order-loading';
import { formatDate, orderStatuses, parseDate, priorities } from '../commandes/order-view';
import { capacityPercentage, delivererParams, onTimePercentage, parseDelivererQuery } from './deliverer-view';
import type { TemplateRef } from '@angular/core';

@Component({
  imports: [RouterLink, DeliveryIncidents, DecimalPipe, PageHeading, Button, DataTable, Alert, ErrorState, Skeleton, Pagination,
    StatusBadge, OrderStatusBadge, Tabs, ReactiveFormsModule, FormField, NativeControl, ConfirmDialog],
  templateUrl: './deliverer-detail.html',
  styleUrl: './deliverers.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DelivererDetail {
  private readonly api = inject(DeliverersApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly permissions = inject(PermissionService);
  private readonly id = this.route.paramMap.pipe(map(params => Number(params.get('id'))), distinctUntilChanged());
  private readonly refreshes = new BehaviorSubject(0);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly context = computed(() => delivererParams(parseDelivererQuery(this.params())));
  protected readonly state = toSignal(combineLatest([this.id, this.refreshes]).pipe(
    switchMap(([id]) => loadOrderData(this.api.get(id))),
  ), { initialValue: { loading: true, data: undefined, error: undefined } });
  protected readonly performance = toSignal(combineLatest([this.id, this.refreshes]).pipe(
    switchMap(([id]) => loadOrderData(this.api.performance(id))),
  ));
  protected readonly tab = signal('overview');
  protected readonly badges = delivererBadges;
  protected readonly orderBadges = orderBadges;
  protected readonly orderStatuses = orderStatuses;
  protected readonly historyStatuses = orderStatuses.filter(status =>
    !['ASSIGNEE', 'PRISE_EN_CHARGE', 'EN_TRANSIT'].includes(status));
  protected readonly onTime = onTimePercentage;
  protected readonly capacity = capacityPercentage;
  private readonly overview = viewChild<TemplateRef<unknown>>('overview');
  private readonly ordersPanel = viewChild<TemplateRef<unknown>>('ordersPanel');
  private readonly statsPanel = viewChild<TemplateRef<unknown>>('statsPanel');
  private readonly confirmation = viewChild(ConfirmDialog);
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly tabs = computed(() => [
    { id: 'overview', label: 'Vue d’ensemble', panel: this.overview() },
    { id: 'active', label: 'Commandes actives', panel: this.ordersPanel() },
    { id: 'history', label: 'Historique', panel: this.ordersPanel() },
    { id: 'performance', label: 'Performances', panel: this.statsPanel() },
  ]);
  protected readonly history = new FormGroup({
    status: new FormControl<OrderStatus | ''>('', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }), to: new FormControl('', { nonNullable: true }),
  });
  protected readonly invalidPeriod = signal(false);
  private readonly historical = signal<{ status?: OrderStatus; from?: string; to?: string }>({});
  protected readonly page = signal(0);
  private readonly orderQuery = computed(() => ({
    tab: this.tab(), active: this.tab() === 'active', page: this.page(), ...this.historical(),
  }));
  protected readonly orders = toSignal(combineLatest([this.id, toObservable(this.orderQuery), this.refreshes]).pipe(
    switchMap(([id, { tab, active, page, status, from, to }]) => tab === 'active' || tab === 'history'
      ? loadOrderData(this.api.orders(id, { active, page, size: 10, ...(active ? {} : { status, from, to }) }))
      : of(undefined)),
  ));
  private readonly referenceCell = viewChild<TemplateRef<TableCell<Order>>>('reference');
  private readonly statusCell = viewChild<TemplateRef<TableCell<Order>>>('status');
  protected readonly rowId = (order: Order) => order.id;
  protected readonly orderColumns = computed<readonly TableColumn<Order>[]>(() => [
    { key: 'numero', label: 'Référence', template: this.referenceCell() },
    { key: 'destination', label: 'Destination', value: order => order.adresseLivraison },
    { key: 'datePrevue', label: 'Livraison prévue', value: order => formatDate(order.datePrevue, true) },
    ...(this.tab() === 'history' ? [
      { key: 'effective', label: 'Livraison effective', value: (order: Order) => formatDate(order.dateLivraisonEffective, true) },
    ] : []),
    { key: 'priorite', label: 'Priorité', value: order => priorities[order.priorite] },
    { key: 'status', label: 'Statut', template: this.statusCell() },
  ]);
  protected readonly distribution = computed(() => {
    const values = this.performance()?.data?.byStatus ?? {};
    const entries = orderStatuses.map(status => ({ status, count: values[status] ?? 0 })).filter(item => item.count > 0);
    const maximum = Math.max(1, ...entries.map(item => item.count));
    return { entries, maximum };
  });

  protected selectTab(tab: string): void { this.page.set(0); this.tab.set(tab); }
  protected refresh(): void { this.refreshes.next(this.refreshes.value + 1); }
  protected filterHistory(): void {
    const data = this.history.getRawValue();
    const from = parseDate(data.from), to = parseDate(data.to);
    if (data.from && !from || data.to && !to || from && to && from > to) {
      this.invalidPeriod.set(true);
      return;
    }
    this.invalidPeriod.set(false);
    this.page.set(0);
    this.historical.set({ status: data.status || undefined, from, to });
  }
  protected requestDelete(): void { if (!this.busy() && this.permissions.can('deliverers.manage')) this.confirmation()?.open(); }
  protected async remove(confirmed: boolean): Promise<void> {
    const courier = this.state().data;
    if (!confirmed || this.busy() || !courier || !this.permissions.can('deliverers.manage')) return;
    this.busy.set(true);
    this.problem.set('');
    try {
      await firstValueFrom(this.api.delete(courier.id));
      this.toast.show({ title: 'Livreur supprimé', tone: 'success' });
      await this.router.navigate(['/livreurs'], { queryParams: this.context() });
    } catch (error) {
      this.problem.set(error instanceof ApiError ? error.message : 'La suppression a échoué.');
      if (error instanceof ApiError && [404, 409, 422].includes(error.status)) this.refresh();
    } finally { this.busy.set(false); }
  }
}
