import { ChangeDetectionStrategy, Component, DOCUMENT, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, map, of, startWith, switchMap, timer } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import type { IncidentType, Order } from '../../core/models/api.models';
import { PermissionService } from '../../core/permissions/permission.service';
import { OrdersApi } from '../../core/services/orders.api';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { Button } from '../../shared/components/ui/button/button';
import { Alert } from '../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl, SearchInput } from '../../shared/components/ui/forms/form-field';
import { ConfirmDialog } from '../../shared/components/ui/overlays/confirm-dialog';
import { ToastService } from '../../shared/components/ui/overlays/toast';
import { OrderStatusBadge } from '../commandes/components/order-status';
import { loadOrderData } from '../commandes/order-loading';
import { formatDate, isReference } from '../commandes/order-view';
import { incidentLabels, incidentTypes, validId } from './incident-view';

@Component({
  imports: [RouterLink, PageHeading, Button, Alert, FormField, NativeControl, SearchInput, ConfirmDialog, ReactiveFormsModule, OrderStatusBadge],
  templateUrl: './incident-report.html',
  styleUrl: './incidents.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IncidentReport {
  private readonly orders = inject(OrdersApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly toast = inject(ToastService);
  private readonly browser = inject(DOCUMENT).defaultView;
  private readonly dialog = viewChild.required(ConfirmDialog);
  private leave?: { result: Promise<boolean>; resolve: (value: boolean) => void };
  protected readonly chosen = signal<Order | null>(null);
  protected readonly submitting = signal(false);
  protected readonly changed = signal(false);
  protected readonly submitted = signal(false);
  protected readonly preselecting = signal(false);
  protected readonly error = signal('');
  protected readonly labels = incidentLabels;
  protected readonly types = incidentTypes;
  protected readonly date = formatDate;
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly form = new FormGroup({
    type: new FormControl<IncidentType | ''>('', { nonNullable: true, validators: Validators.required }),
    description: new FormControl('', { nonNullable: true, validators: Validators.maxLength(1000) }),
  });
  protected readonly searchState = toSignal(this.search.valueChanges.pipe(startWith(''), map(value => value.trim()), switchMap(reference => {
    if (!reference || !isReference(reference)) return of(undefined);
    return timer(350).pipe(
      switchMap(() => loadOrderData(this.orders.list({ reference, page: 0, size: 5 }))),
      startWith({ loading: true, data: undefined, error: undefined }),
    );
  })));

  constructor() {
    const id = validId(this.route.snapshot.queryParamMap.get('orderId'));
    if (id) {
      this.preselecting.set(true);
      this.orders.get(id).pipe(catchError(() => {
        this.error.set('Commande indisponible. Recherchez une autre référence.');
        return of(null);
      }), takeUntilDestroyed()).subscribe(order => {
        this.chosen.set(order);
        this.preselecting.set(false);
      });
    }
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.changed.set(true));
    effect(onCleanup => {
      if (!this.changed() || !this.browser) return;
      const warn = (event: BeforeUnloadEvent) => event.preventDefault();
      this.browser.addEventListener('beforeunload', warn);
      onCleanup(() => this.browser?.removeEventListener('beforeunload', warn));
    });
  }

  protected select(order: Order | null): void {
    this.chosen.set(order);
    this.changed.set(true);
    this.error.set('');
    this.search.setValue('');
  }

  protected async save(): Promise<void> {
    if (this.submitting() || !this.permissions.can('incidents.report')) return;
    this.submitted.set(true);
    this.form.markAllAsTouched();
    const order = this.chosen();
    const values = this.form.getRawValue();
    if (!order || !values.type || this.form.invalid) return;
    this.submitting.set(true);
    this.error.set('');
    try {
      const incident = await firstValueFrom(this.orders.reportIncident(order.id, {
        type: values.type, description: values.description.trim() || null,
      }));
      this.changed.set(false);
      this.submitting.set(false);
      this.toast.show({ title: 'Incident signalé', tone: 'success' });
      await this.router.navigate(['/incidents', incident.id], { replaceUrl: true });
    } catch (error) {
      this.error.set(error instanceof ApiError ? error.message : 'Le signalement a échoué.');
    } finally { this.submitting.set(false); }
  }

  mayLeave(destination: string): boolean | Promise<boolean> {
    if (destination.startsWith('/connexion?') && !this.permissions.can('incidents.read')) return true;
    if (this.submitting()) return false;
    if (!this.changed()) return true;
    if (!this.leave) {
      let complete!: (value: boolean) => void;
      const result = new Promise<boolean>(resolve => { complete = resolve; });
      this.leave = { result, resolve: complete };
      this.dialog().open();
    }
    return this.leave.result;
  }
  protected decide(value: boolean): void { this.leave?.resolve(value); this.leave = undefined; }
}
