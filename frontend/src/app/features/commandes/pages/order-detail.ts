import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ChevronLeft } from 'lucide-angular';
import { BehaviorSubject, combineLatest, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { ApiError } from '../../../core/http/api-error';
import type { Order } from '../../../core/models/api.models';
import { PermissionService } from '../../../core/permissions/permission.service';
import { OrdersApi } from '../../../core/services/orders.api';
import { PageHeading } from '../../../shared/components/page-heading/page-heading';
import { ErrorState, Skeleton } from '../../../shared/components/ui/feedback/feedback';
import { StatusBadge } from '../../../shared/components/ui/status-badge/status-badge';
import { LucideAngularModule } from 'lucide-angular';
import { OrderActions } from '../components/order-actions';
import { OrderStatusBadge } from '../components/order-status';
import { loadOrderData, type OrderLoad } from '../order-loading';
import { formatAmount, formatDate, listParams, parseOrdersQuery, priorities } from '../order-view';

@Component({
  imports: [RouterLink, PageHeading, ErrorState, Skeleton, StatusBadge, OrderActions, OrderStatusBadge, LucideAngularModule],
  templateUrl: './order-detail.html',
  styleUrl: './order-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderDetail {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(OrdersApi);
  private readonly permissions = inject(PermissionService);
  private readonly changes = new BehaviorSubject(0);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });

  protected readonly financials = computed(() => this.permissions.can('finance.read'));
  protected readonly back = computed(() => listParams(parseOrdersQuery(this.params(), this.financials())));
  protected readonly arrow = ChevronLeft;
  protected readonly formatDate = formatDate;
  protected readonly amount = formatAmount;
  protected readonly priorities = priorities;

  protected readonly state = toSignal(combineLatest([
    this.route.paramMap.pipe(map(params => params.get('id')), distinctUntilChanged()), this.changes,
  ]).pipe(switchMap(([param]) => {
    const id = Number(param);
    return param && /^[1-9]\d*$/.test(param) && Number.isSafeInteger(id)
      ? loadOrderData(this.api.get(id))
      : of<OrderLoad<Order>>({ loading: false, error: new ApiError(404, 'Cette référence est introuvable.') });
  })), { initialValue: { loading: true, data: undefined, error: undefined } });

  protected readonly events = computed(() => {
    const order = this.state().data;
    if (!order) return [];
    return [
      { label: 'Création', date: order.dateCreation },
      { label: 'Attribution', date: order.dateAssignation },
      { label: 'Prise en charge', date: order.datePriseEnCharge },
      { label: 'Départ en livraison', date: order.dateDebutTransit },
      { label: 'Livraison confirmée', date: order.dateLivraisonEffective },
    ].filter(event => event.date != null);
  });

  protected editOrder(id: number): void {
    void this.router.navigate(['/commandes', id, 'modifier'], { queryParams: this.back() });
  }

  protected refresh(): void { this.changes.next(this.changes.value + 1); }
}
