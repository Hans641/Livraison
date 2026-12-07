import { ChangeDetectionStrategy, Component, computed, DOCUMENT, effect, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, combineLatest, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { ApiError } from '../../../core/http/api-error';
import type { Order } from '../../../core/models/api.models';
import { PermissionService } from '../../../core/permissions/permission.service';
import { ClientsApi } from '../../../core/services/clients.api';
import { OrdersApi } from '../../../core/services/orders.api';
import { PageHeading } from '../../../shared/components/page-heading/page-heading';
import { ErrorState, Skeleton } from '../../../shared/components/ui/feedback/feedback';
import { ConfirmDialog } from '../../../shared/components/ui/overlays/confirm-dialog';
import { ToastService } from '../../../shared/components/ui/overlays/toast';
import { OrderEditor } from '../components/order-editor';
import { editableOrder } from '../order-form-model';
import { loadOrderData, type OrderLoad } from '../order-loading';
import { listParams, parseOrdersQuery } from '../order-view';

@Component({
  imports: [RouterLink, PageHeading, ErrorState, Skeleton, ConfirmDialog, OrderEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`section { padding: var(--space-5); }`],
  template: `
    <div class="ui-stack">
      <app-page-heading
        [title]="editing ? 'Modifier la commande' : 'Nouvelle commande'"
        [description]="editing ? 'Mettez à jour les informations de livraison et du colis.' : 'Sélectionnez un client et renseignez les informations de livraison.'" />

      @let result = state();
      @if (result.loading) {
        <section class="surface"><ui-skeleton kind="form" label="Chargement de la commande" /></section>
      } @else if (result.error; as error) {
        <section class="surface">
          <ui-error-state
            [title]="error.status === 404 ? 'Commande introuvable' : 'Chargement impossible'"
            [message]="error.message" [retryable]="error.status !== 404 && error.status !== 403" (retry)="retry()" />
          <a routerLink="/commandes" [queryParams]="context()">Retour aux commandes</a>
        </section>
      } @else if (result.data && !canEdit(result.data.statut)) {
        <section class="surface ui-stack">
          <h2 class="ui-section-title">Modification indisponible</h2>
          <p class="ui-secondary">Seules les commandes au statut « Créée » peuvent être modifiées.</p>
          <a [routerLink]="['/commandes', result.data.id]" [queryParams]="context()">Retour à la commande</a>
        </section>
      } @else {
        @let selected = preselection();
        @if (selected?.loading) {
          <section class="surface"><ui-skeleton kind="form" label="Chargement du client" /></section>
        } @else {
          @if (selected?.error) { <p class="ui-secondary" role="status">Client présélectionné indisponible. Choisissez un client dans le formulaire.</p> }
          <app-order-editor [order]="result.data ?? undefined" [initialClient]="selected?.data" (saved)="complete($event)" (cancel)="back()" />
        }
      }

      <ui-confirm-dialog #discard title="Abandonner les modifications ?"
        description="Les informations saisies seront perdues si vous quittez ce formulaire."
        actionLabel="Abandonner" (closed)="finishLeaving($event)" />
    </div>
  `,
})
export class OrderEditorPage {
  private readonly document = inject(DOCUMENT);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly clients = inject(ClientsApi);
  private readonly api = inject(OrdersApi);
  private readonly toasts = inject(ToastService);
  private readonly permissions = inject(PermissionService);
  private readonly editor = viewChild(OrderEditor);
  private readonly discard = viewChild.required('discard', { read: ConfirmDialog });
  private readonly reload = new BehaviorSubject(0);
  private pendingLeave?: { result: Promise<boolean>; resolve: (confirmed: boolean) => void };

  protected readonly editing = this.route.snapshot.paramMap.has('id');
  protected readonly canEdit = editableOrder;
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly context = computed(() => listParams(parseOrdersQuery(this.params(), this.permissions.can('finance.read'))));

  protected readonly state = toSignal(combineLatest([
    this.route.paramMap.pipe(map(params => params.get('id'))), this.reload,
  ]).pipe(switchMap(([raw]) => {
    if (!this.editing) return of<OrderLoad<Order | null>>({ loading: false, data: null });
    const id = Number(raw);
    return raw && /^[1-9]\d*$/.test(raw) && Number.isSafeInteger(id)
      ? loadOrderData(this.api.get(id))
      : of<OrderLoad<Order | null>>({ loading: false, error: new ApiError(404, 'Cette commande est indisponible.') });
  })), { initialValue: { loading: true, data: undefined, error: undefined } });

  protected readonly preselection = toSignal(this.route.queryParamMap.pipe(
    map(params => params.get('clientId')), distinctUntilChanged(),
    switchMap(value => !this.editing && this.permissions.can('clients.read') && value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))
      ? loadOrderData(this.clients.get(Number(value))) : of(undefined)),
  ));

  constructor() {
    effect(onCleanup => {
      const browser = this.document.defaultView;
      if (!browser || !this.editor()?.hasChanges()) return;
      const warn = (event: BeforeUnloadEvent) => event.preventDefault();
      browser.addEventListener('beforeunload', warn);
      onCleanup(() => browser.removeEventListener('beforeunload', warn));
    });
  }

  mayLeave(destination: string): boolean | Promise<boolean> {
    // A session-expiry redirect must remain available even with an incomplete form.
    if (destination.startsWith('/connexion?') && !this.permissions.can('orders.read')) return true;
    const editor = this.editor();
    if (editor?.isSaving()) return false;
    if (!editor?.hasChanges()) return true;
    if (!this.pendingLeave) {
      let resolve!: (confirmed: boolean) => void;
      const result = new Promise<boolean>(accept => { resolve = accept; });
      this.pendingLeave = { result, resolve };
      this.discard().open();
    }
    return this.pendingLeave.result;
  }

  protected finishLeaving(confirmed: boolean): void {
    this.pendingLeave?.resolve(confirmed);
    this.pendingLeave = undefined;
  }

  protected retry(): void { this.reload.next(this.reload.value + 1); }

  protected complete(order: Order): void {
    this.toasts.show({ title: this.editing ? 'Commande mise à jour' : 'Commande créée', description: order.numero, tone: 'success' });
    void this.router.navigate(['/commandes', order.id], { queryParams: this.context(), replaceUrl: true });
  }

  protected back(): void {
    const order = this.state().data;
    void this.router.navigate(order ? ['/commandes', order.id] : ['/commandes'], { queryParams: this.context() });
  }
}
