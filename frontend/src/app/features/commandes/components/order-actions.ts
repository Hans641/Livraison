import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Eye, Pencil, UserRoundPlus } from 'lucide-angular';
import { firstValueFrom, type Observable } from 'rxjs';
import { ApiError } from '../../../core/http/api-error';
import type { DeliveryProof, Order } from '../../../core/models/api.models';
import { PermissionService } from '../../../core/permissions/permission.service';
import { OrdersApi } from '../../../core/services/orders.api';
import { Button } from '../../../shared/components/ui/button/button';
import { FormField, NativeControl } from '../../../shared/components/ui/forms/form-field';
import { ConfirmDialog } from '../../../shared/components/ui/overlays/confirm-dialog';
import { DropdownMenu, type MenuItem } from '../../../shared/components/ui/overlays/dropdown-menu';
import { Modal } from '../../../shared/components/ui/overlays/modal';
import { ToastService } from '../../../shared/components/ui/overlays/toast';
import { AssignmentDialog } from '../../suivi/components/assignment-dialog';
import { editableOrder } from '../order-form-model';
import { actionDefinitions, availableActions, type OrderAction } from './order-action-policy';

@Component({
  selector: 'app-order-actions',
  imports: [AssignmentDialog, DropdownMenu, ConfirmDialog, Modal, Button, FormField, NativeControl, ReactiveFormsModule],
  template: `
    @if (items().length) {
      <ui-dropdown-menu [label]="'Actions pour ' + order().numero" [items]="items()"
        [iconOnly]="compact()" [loading]="busy()" (selected)="choose($event)" />
      @if (allowed().includes('assign')) {
        <app-assignment-dialog [order]="order()" (changed)="changed.emit()" />
      }
      <ui-confirm-dialog #confirmation
        title="Confirmer l’action" [description]="actionLabel() + ' · ' + order().numero + '. Confirmer la modification ?'"
        (closed)="confirm($event)" />
      <ui-modal #proofDialog title="Confirmer la livraison">
        <form [formGroup]="proof" class="ui-stack" (ngSubmit)="submitProof()">
          <ui-form-field [controlId]="'proof-name-' + order().id" label="Nom du réceptionnaire" [required]="true"
            [error]="proof.controls.name.touched && proof.controls.name.invalid ? 'Saisissez le nom du réceptionnaire.' : undefined">
            <input uiInput type="text" formControlName="name" maxlength="255" required />
          </ui-form-field>
          <ui-form-field [controlId]="'proof-comment-' + order().id" label="Commentaire">
            <textarea uiInput formControlName="comment" maxlength="255"></textarea>
          </ui-form-field>
          <button uiButton type="submit" variant="primary" [loading]="busy()">Confirmer la livraison</button>
        </form>
      </ui-modal>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderActions {
  private readonly permissions = inject(PermissionService);
  private readonly api = inject(OrdersApi);
  private readonly toasts = inject(ToastService);
  private readonly confirmation = viewChild('confirmation', { read: ConfirmDialog });
  private readonly assignment = viewChild(AssignmentDialog);
  private readonly proofDialog = viewChild('proofDialog', { read: Modal });
  private readonly pending = signal<OrderAction | null>(null);

  readonly order = input.required<Order>();
  readonly compact = input(false);
  readonly showEditing = input(true);
  readonly includeDetails = input(false);
  readonly editRequested = output<void>();
  readonly detailsRequested = output<void>();
  readonly changed = output<void>();
  protected readonly busy = signal(false);
  protected readonly proof = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    comment: new FormControl('', { nonNullable: true }),
  });
  protected readonly allowed = computed(() => availableActions(this.order().statut, permission => this.permissions.can(permission)));
  protected readonly canEdit = computed(() => this.showEditing() && editableOrder(this.order().statut) && this.permissions.can('orders.update'));
  protected readonly items = computed<readonly MenuItem[]>(() => [
    ...(this.includeDetails() ? [{ id: 'details', label: 'Consulter les détails', icon: Eye }] : []),
    ...(this.canEdit() ? [{ id: 'edit', label: 'Modifier la commande', icon: Pencil }] : []),
    ...(this.allowed().includes('assign') ? [{ id: 'manual', label: 'Attribuer manuellement', icon: UserRoundPlus }] : []),
    ...this.allowed().map(id => ({ id, ...actionDefinitions[id] })),
  ]);
  protected readonly actionLabel = computed(() => {
    const action = this.pending();
    return action ? actionDefinitions[action].label : 'Confirmer l’action';
  });

  protected choose(id: string): void {
    if (this.busy()) return;
    if (id === 'details') {
      this.detailsRequested.emit();
      return;
    }
    if (id === 'edit' && this.canEdit()) {
      this.editRequested.emit();
      return;
    }
    if (id === 'manual') {
      this.assignment()?.open();
      return;
    }
    const action = this.allowed().find(candidate => candidate === id);
    if (!action) return;
    if (action === 'deliver') {
      this.proof.reset();
      this.proofDialog()?.open();
    } else {
      this.pending.set(action);
      // Le signal est lu par le template du dialogue à son ouverture.
      this.confirmation()?.open();
    }
  }

  protected confirm(confirmed: boolean): void {
    const action = this.pending();
    this.pending.set(null);
    if (confirmed && action) void this.mutate(action);
  }

  protected submitProof(): void {
    const name = this.proof.controls.name.value.trim();
    if (!name) this.proof.controls.name.setValue('');
    if (this.proof.invalid) {
      this.proof.markAllAsTouched();
      return;
    }
    void this.mutate('deliver');
  }

  private async mutate(action: OrderAction): Promise<void> {
    if (this.busy() || !this.allowed().includes(action)) return;
    this.busy.set(true);
    if (action === 'deliver') this.proof.disable();
    try {
      const response = await firstValueFrom(this.request(action, this.order().id));
      this.proofDialog()?.close();
      if (action === 'assign' && 'nomLivreur' in response) {
        this.toasts.show({ title: 'Attribution automatique réussie', description: response.nomLivreur ?? undefined, tone: 'success' });
      } else if (action === 'deliver' && 'codeConfirmation' in response) {
        this.toasts.show({ title: 'Livraison confirmée', description: 'Code de confirmation : ' + response.codeConfirmation, tone: 'success' });
      } else {
        this.toasts.show({ title: 'Commande mise à jour', tone: 'success' });
      }
      this.changed.emit();
    } catch (error) {
      if (!(error instanceof ApiError && (error.status === 401 || error.code === 'CSRF_REJECTED'))) {
        this.toasts.show({ title: 'Action impossible', description: error instanceof ApiError
          ? error.message : 'La modification n’a pas pu être confirmée.', tone: 'danger' });
      }
      if (error instanceof ApiError && (error.status === 409 || error.status === 400 || (action === 'assign' && error.status === 422))) {
        this.changed.emit();
      }
    } finally {
      if (action === 'deliver') this.proof.enable();
      this.busy.set(false);
    }
  }

  private request(action: OrderAction, id: number): Observable<Order | DeliveryProof> {
    switch (action) {
      case 'assign': return this.api.assign(id);
      case 'pickup': return this.api.pickup(id);
      case 'start': return this.api.start(id);
      case 'fail': return this.api.fail(id);
      case 'return': return this.api.returnOrder(id);
      case 'cancel': return this.api.cancel(id);
      case 'deliver': return this.api.deliver(id, {
        nomReceptionnaire: this.proof.controls.name.value.trim(),
        commentaire: this.proof.controls.comment.value.trim() || null,
      });
    }
  }
}
