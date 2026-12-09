import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, type TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Filter, LucideAngularModule, Plus, RefreshCw } from 'lucide-angular';
import { BehaviorSubject, combineLatest, debounceTime, distinctUntilChanged, switchMap } from 'rxjs';
import type { Order, OrderPriority, OrderStatus } from '../../../core/models/api.models';
import { PermissionService } from '../../../core/permissions/permission.service';
import { OrdersApi } from '../../../core/services/orders.api';
import { PageHeading } from '../../../shared/components/page-heading/page-heading';
import { Button } from '../../../shared/components/ui/button/button';
import { DataTable, type TableCell, type TableColumn, type TableSort } from '../../../shared/components/ui/data-table/data-table';
import { Alert } from '../../../shared/components/ui/feedback/feedback';
import { FilterBar } from '../../../shared/components/ui/filter-bar/filter-bar';
import { FormField, NativeControl, SearchInput } from '../../../shared/components/ui/forms/form-field';
import { Modal } from '../../../shared/components/ui/overlays/modal';
import { Pagination } from '../../../shared/components/ui/pagination/pagination';
import { StatusBadge } from '../../../shared/components/ui/status-badge/status-badge';
import { OrderActions } from '../components/order-actions';
import { OrderStatusBadge } from '../components/order-status';
import { OrderSummaryCards } from '../components/order-summary';
import { lastDeliveryEvent } from '../../suivi/components/delivery-events';
import { loadOrderData } from '../order-loading';
import {
  formatAmount, formatDate, isReference, listParams, listRequest, orderPriorities, orderStatuses,
  pageSizes, parseOrdersQuery, priorities, statusPresentation, validSort, type OrdersQuery,
} from '../order-view';

@Component({
  imports: [PageHeading, LucideAngularModule, RouterLink, Button, DataTable, Pagination, FilterBar, Modal, FormField,
    NativeControl, SearchInput, ReactiveFormsModule, StatusBadge, OrderStatusBadge, OrderSummaryCards, OrderActions, Alert],
  templateUrl: './orders-list.html',
  styleUrl: './orders-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrdersList {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(OrdersApi);
  private readonly permissions = inject(PermissionService);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly refreshes = new BehaviorSubject(0);

  protected readonly tracking = this.route.snapshot.data['section'] === 'tracking';
  protected readonly sectionPath = this.tracking ? '/suivi' : '/commandes';
  protected readonly financials = computed(() => !this.tracking && this.permissions.can('finance.read'));
  protected readonly query = computed(() => parseOrdersQuery(this.params(), this.financials()));
  protected readonly reference = computed(() => this.query().reference ?? '');
  protected readonly createIcon = Plus;
  protected readonly canCreate = computed(() => !this.tracking && this.permissions.can('orders.create'));
  protected editOrder(id: number): void {
    void this.router.navigate(['/commandes', id, 'modifier'], { queryParams: this.context() });
  }
  protected readonly context = computed(() => listParams(this.query()));
  protected readonly sort = computed<TableSort>(() => ({ key: this.query().sort, direction: this.query().direction }));

  private readonly queryChanges = toObservable(this.query).pipe(
    distinctUntilChanged((left, right) => JSON.stringify(left) === JSON.stringify(right)),
  );
  protected readonly results = toSignal(combineLatest([this.queryChanges, this.refreshes]).pipe(
    switchMap(([query]) => loadOrderData(this.api.list(listRequest(query)))),
  ), { initialValue: { loading: true, data: undefined, error: undefined } });
  protected readonly summary = toSignal(this.refreshes.pipe(
    switchMap(() => loadOrderData(this.api.summary())),
  ), { initialValue: { loading: true, data: undefined, error: undefined } });

  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly filterForm = new FormGroup({
    delayed: new FormControl(false, { nonNullable: true }),
    status: new FormControl<OrderStatus | ''>('', { nonNullable: true }),
    priority: new FormControl<OrderPriority | ''>('', { nonNullable: true }),
    plannedFrom: new FormControl('', { nonNullable: true }),
    plannedTo: new FormControl('', { nonNullable: true }),
  });
  protected readonly invalidPeriod = signal(false);
  protected readonly invalidReference = signal(false);
  protected readonly filterCount = computed(() => {
    const query = this.query();
    return [query.delayed, query.status, query.priority, query.plannedFrom, query.plannedTo].filter(Boolean).length;
  });
  protected readonly statuses = orderStatuses;
  protected readonly priorities = orderPriorities;
  protected readonly priorityLabel = priorities;
  protected readonly statusLabel = statusPresentation;
  protected readonly date = formatDate;
  protected readonly pageSizes = pageSizes;
  protected readonly refreshIcon = RefreshCw;
  protected readonly filterIcon = Filter;
  protected readonly identify = (order: Order) => order.id;

  private readonly filters = viewChild('filters', { read: Modal });
  private readonly referenceCell = viewChild<TemplateRef<TableCell<Order>>>('referenceCell');
  private readonly deliveryCell = viewChild<TemplateRef<TableCell<Order>>>('deliveryCell');
  private readonly statusCell = viewChild<TemplateRef<TableCell<Order>>>('statusCell');
  private readonly actionCell = viewChild<TemplateRef<TableCell<Order>>>('actionCell');

  protected readonly columns = computed<readonly TableColumn<Order>[]>(() => [
    { key: 'numero', label: 'Référence', sortable: true, template: this.referenceCell() },
    { key: 'client', label: 'Client', value: row => row.nomClient },
    { key: 'destination', label: 'Destination', template: this.deliveryCell() },
    { key: 'livreur', label: 'Livreur', value: row => row.nomLivreur ?? 'Non attribué' },
    { key: 'datePrevue', label: 'Livraison prévue', sortable: true, value: row => formatDate(row.datePrevue, this.query().delayed) },
    ...(this.tracking ? [
      { key: 'priorite', label: 'Priorité', value: (row: Order) => priorities[row.priorite] },
      { key: 'dateAssignation', label: 'Attribution', value: (row: Order) => formatDate(row.dateAssignation, true) },
      { key: 'lastEvent', label: 'Dernier jalon', value: (row: Order) => formatDate(lastDeliveryEvent(row)?.date, true) },
    ] : []),
    { key: 'statut', label: 'Statut', sortable: true, template: this.statusCell() },
    ...(this.financials() ? [{ key: 'prix', label: 'Montant', numeric: true, sortable: true, value: (row: Order) => formatAmount(row.prix) }] : []),
    { key: 'actions', label: 'Actions', template: this.actionCell() },
  ]);

  constructor() {
    effect(() => {
      this.search.setValue(this.reference(), { emitEvent: false });
      this.invalidReference.set(false);
    });
    this.search.valueChanges.pipe(debounceTime(350), takeUntilDestroyed()).subscribe(value => {
      if (value !== this.search.value) return;
      const reference = value.trim();
      const invalid = reference.length > 0 && !isReference(reference);
      this.invalidReference.set(invalid);
      if (!invalid && reference !== this.reference()) this.update({ reference: reference || undefined, page: 0 }, true);
    });
    effect(() => {
      const result = this.results().data;
      if (!result || result.content.length) return;
      const lastPage = Math.max(0, result.totalPages - 1);
      if (result.number > lastPage && result.number === this.query().page) this.update({ page: lastPage }, true);
    });
  }

  protected refresh(): void { this.refreshes.next(this.refreshes.value + 1); }

  protected openFilters(): void {
    const { delayed, status, priority, plannedFrom, plannedTo } = this.query();
    this.filterForm.setValue({
      delayed: delayed ?? false, status: status ?? '', priority: priority ?? '', plannedFrom: plannedFrom ?? '', plannedTo: plannedTo ?? '',
    });
    this.invalidPeriod.set(false);
    this.filters()?.open();
  }

  protected applyFilters(): void {
    const { delayed, status, priority, plannedFrom, plannedTo } = this.filterForm.getRawValue();
    if (plannedFrom && plannedTo && plannedFrom > plannedTo) {
      this.invalidPeriod.set(true);
      return;
    }
    this.update({ delayed: delayed || undefined, status: status || undefined, priority: priority || undefined,
      plannedFrom: plannedFrom || undefined, plannedTo: plannedTo || undefined, page: 0 });
    this.filters()?.close();
  }

  protected resetFilters(): void {
    this.search.setValue('', { emitEvent: false });
    this.invalidReference.set(false);
    this.update({ delayed: undefined, reference: undefined, status: undefined, priority: undefined,
      plannedFrom: undefined, plannedTo: undefined, page: 0 });
    this.filters()?.close();
  }

  protected update(partial: Partial<OrdersQuery>, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: listParams({ ...this.query(), ...partial }),
      replaceUrl,
    });
  }

  protected changeSort(sort: TableSort): void {
    if (validSort(sort.key, this.financials())) this.update({ sort: sort.key, direction: sort.direction, page: 0 });
  }

  protected openDetails(id: number): void {
    void this.router.navigate([this.sectionPath, id], { queryParams: this.context() });
  }
}
