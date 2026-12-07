import { ChangeDetectionStrategy, Component, inject, input, output, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject, Subject, distinctUntilChanged, firstValueFrom, map, of, startWith, switchMap, timer } from 'rxjs';
import { ApiError } from '../../../core/http/api-error';
import type { AssignmentCandidate, Order, Page } from '../../../core/models/api.models';
import { PermissionService } from '../../../core/permissions/permission.service';
import { OrdersApi } from '../../../core/services/orders.api';
import { Button } from '../../../shared/components/ui/button/button';
import { Alert } from '../../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl, SearchInput } from '../../../shared/components/ui/forms/form-field';
import { Modal } from '../../../shared/components/ui/overlays/modal';
import { ToastService } from '../../../shared/components/ui/overlays/toast';
import { loadOrderData, type OrderLoad } from '../../commandes/order-loading';
import { formatDate } from '../../commandes/order-view';

@Component({
  selector: 'app-assignment-dialog',
  imports: [Modal, Button, Alert, FormField, NativeControl, SearchInput, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    .candidate { display: grid; gap: var(--space-1); padding: var(--space-2); border: 1px solid var(--color-border); border-radius: var(--radius-md); overflow-wrap: anywhere; }
    .candidate input { accent-color: var(--color-primary-ink); }
    .candidate label { display: flex; align-items: center; gap: var(--space-2); }
    .candidate p { margin-inline-start: var(--space-5); }
  `],
  template: `
    <ui-modal title="Attribution manuelle" (closed)="closed()">
      <div class="ui-stack">
        <p><strong>{{ order().numero }}</strong> · {{ order().adresseLivraison }}</p>
        <p class="ui-secondary">{{ order().zone }} · {{ order().poids }} kg · {{ date(order().datePrevue, true) }}</p>
        <ui-form-field [controlId]="'candidate-query-' + order().id" label="Rechercher par nom">
          <ui-search><input uiSearchInput type="search" maxlength="100" [formControl]="search" /></ui-search>
        </ui-form-field>
        @if (problem(); as error) {
          <ui-alert title="Attribution impossible" tone="danger">{{ error }}</ui-alert>
        }
        @if (state(); as result) {
          @if (result.loading) {
            <p class="ui-secondary" role="status">Chargement des livreurs éligibles…</p>
          } @else if (result.error; as error) {
            <ui-alert title="Liste indisponible" tone="warning">{{ error.message }}</ui-alert>
            <button uiButton variant="outline" [disabled]="busy()" (click)="changePage(pageIndex)">Réessayer</button>
          } @else if (result.data; as page) {
            <div class="ui-stack" role="group" aria-label="Livreurs éligibles">
              @for (candidate of page.content; track candidate.id) {
                <div class="candidate">
                  <label>
                    <input type="radio" [name]="'assignment-' + order().id" [attr.aria-describedby]="'candidate-' + order().id + '-' + candidate.id"
                      [checked]="selected()?.id === candidate.id" [disabled]="busy()" (change)="selected.set(candidate)" />
                    <strong>{{ candidate.nom }}</strong>
                  </label>
                  <p class="ui-secondary" [id]="'candidate-' + order().id + '-' + candidate.id">
                    Disponible · {{ candidate.zoneActivite }} · {{ candidate.vehicule }} · {{ candidate.capaciteMaximale }} kg max.
                  </p>
                </div>
              } @empty {
                <p class="ui-secondary" role="status">{{ search.value.trim() ? 'Aucun livreur éligible ne correspond à cette recherche.' : 'Aucun livreur éligible pour cette commande.' }}</p>
              }
            </div>
            @if (page.totalPages > 1 || page.number > 0) {
              <div class="ui-cluster">
                <button uiButton variant="outline" size="small" [disabled]="busy() || page.first" (click)="changePage(page.number - 1)">Précédents</button>
                <span class="ui-caption">Page {{ page.number + 1 }} sur {{ page.totalPages || 1 }}</span>
                <button uiButton variant="outline" size="small" [disabled]="busy() || page.last" (click)="changePage(page.number + 1)">Suivants</button>
              </div>
            }
          }
        }
        @if (selected(); as candidate) {
          <p role="status">Livreur sélectionné : <strong>{{ candidate.nom }}</strong></p>
        }
      </div>
      <div dialog-actions class="ui-cluster">
        <button uiButton variant="outline" [disabled]="busy()" (click)="dialog().close()">Annuler</button>
        <button uiButton variant="primary" [disabled]="!selected()" [loading]="busy()" (click)="confirm()">Confirmer l’attribution</button>
      </div>
    </ui-modal>
  `,
})
export class AssignmentDialog {
  private readonly api = inject(OrdersApi);
  private readonly permissions = inject(PermissionService);
  private readonly toasts = inject(ToastService);
  protected readonly dialog = viewChild.required(Modal);
  private readonly target = new BehaviorSubject<number | null>(null);
  private readonly pages = new Subject<number>();
  readonly order = input.required<Order>();
  readonly changed = output<void>();
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | undefined>(undefined);
  protected readonly selected = signal<AssignmentCandidate | undefined>(undefined);
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly date = formatDate;
  protected pageIndex = 0;
  private refreshOnClose = false;

  protected readonly state = toSignal(this.target.pipe(
    switchMap(id => id === null ? of(undefined) : this.search.valueChanges.pipe(
      startWith(this.search.value),
      map(value => value.trim()),
      distinctUntilChanged(),
      switchMap((recherche, index) => timer(index === 0 ? 0 : 350).pipe(
        switchMap(() => this.pages.pipe(
          startWith(0),
          switchMap(page => {
            this.pageIndex = page;
            return loadOrderData(this.api.assignmentCandidates(id, { recherche, page, size: 5 }));
          }),
        )),
        startWith<OrderLoad<Page<AssignmentCandidate>>>({ loading: true }),
      )),
    )),
  ));

  open(): void {
    if (this.busy() || !this.permissions.can('orders.operate') || this.order().statut !== 'CREEE') return;
    this.selected.set(undefined);
    this.problem.set(undefined);
    this.search.reset('', { emitEvent: false });
    this.target.next(this.order().id);
    this.dialog().open();
  }

  protected changePage(page: number): void { this.pages.next(page); }

  protected closed(): void {
    this.target.next(null);
    if (this.refreshOnClose) {
      this.refreshOnClose = false;
      this.changed.emit();
    }
  }

  protected async confirm(): Promise<void> {
    const id = this.target.value;
    const candidate = this.selected();
    if (id === null || this.busy() || !candidate || !this.permissions.can('orders.operate')) return;
    this.busy.set(true);
    this.search.disable({ emitEvent: false });
    this.problem.set(undefined);
    try {
      const order = await firstValueFrom(this.api.assign(id, candidate.id));
      this.refreshOnClose = false;
      this.dialog().close();
      this.toasts.show({ title: 'Livreur attribué', description: order.nomLivreur ?? undefined, tone: 'success' });
      this.changed.emit();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'L’attribution n’a pas pu être confirmée.';
      const stale = error instanceof ApiError && [400, 404, 409, 422].includes(error.status);
      if (this.target.value === null) {
        this.toasts.show({ title: 'Attribution impossible', description: message, tone: 'danger' });
        if (stale) this.changed.emit();
      } else {
        this.problem.set(message);
        if (stale) {
          this.refreshOnClose = true;
          this.selected.set(undefined);
          this.pages.next(0);
        }
      }
    } finally {
      this.search.enable({ emitEvent: false });
      this.busy.set(false);
    }
  }
}
