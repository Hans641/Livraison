import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { combineLatest, distinctUntilChanged, firstValueFrom, map, of, switchMap } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { PermissionService } from '../../core/permissions/permission.service';
import { IncidentsApi } from '../../core/services/incidents.api';
import { OrdersApi } from '../../core/services/orders.api';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { Button } from '../../shared/components/ui/button/button';
import { Alert, ErrorState, Skeleton } from '../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl } from '../../shared/components/ui/forms/form-field';
import { Modal } from '../../shared/components/ui/overlays/modal';
import { ToastService } from '../../shared/components/ui/overlays/toast';
import { StatusBadge } from '../../shared/components/ui/status-badge/status-badge';
import { formatDate } from '../commandes/order-view';
import { loadOrderData } from '../commandes/order-loading';
import { incidentLabels, incidentStatus } from './incident-view';

@Component({
  imports: [RouterLink, PageHeading, Button, Alert, ErrorState, Skeleton, FormField, NativeControl, Modal, StatusBadge, ReactiveFormsModule],
  templateUrl: './incident-detail.html',
  styleUrl: './incidents.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IncidentDetail {
  private readonly api = inject(IncidentsApi);
  private readonly orders = inject(OrdersApi);
  private readonly route = inject(ActivatedRoute);
  private readonly toasts = inject(ToastService);
  protected readonly permissions = inject(PermissionService);
  private readonly revision = signal(0);
  private readonly modal = viewChild.required(Modal);
  protected readonly state = toSignal(combineLatest([
    this.route.paramMap.pipe(map(params => Number(params.get('id'))), distinctUntilChanged()), toObservable(this.revision),
  ]).pipe(switchMap(([id]) => loadOrderData(this.api.get(id)))));
  protected readonly order = toSignal(toObservable(this.state).pipe(
    map(state => state?.data?.commandeId), distinctUntilChanged(),
    switchMap(id => id ? loadOrderData(this.orders.get(id)) : of(undefined)),
  ));
  protected readonly statuses = incidentStatus;
  protected readonly labels = incidentLabels;
  protected readonly date = formatDate;
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly form = new FormGroup({
    resolution: new FormControl('', { nonNullable: true, validators: [
      Validators.maxLength(255), control => control.value.trim() ? null : { required: true },
    ] }),
  });

  protected refresh(): void { this.revision.update(value => value + 1); }
  protected open(): void {
    if (!this.permissions.can('incidents.resolve')) return;
    this.problem.set('');
    this.form.reset();
    this.modal().open();
  }
  protected async resolve(): Promise<void> {
    const incident = this.state()?.data;
    if (!incident || this.busy() || !this.permissions.can('incidents.resolve') || incident.resolution?.trim()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy.set(true);
    this.problem.set('');
    try {
      await firstValueFrom(this.api.resolve(incident.id, this.form.controls.resolution.value.trim()));
      this.modal().close();
      this.toasts.show({ title: 'Incident résolu', tone: 'success' });
      this.refresh();
    } catch (error) {
      this.problem.set(error instanceof ApiError ? error.message : 'La résolution a échoué.');
      if (error instanceof ApiError && [404, 409].includes(error.status)) this.refresh();
    } finally { this.busy.set(false); }
  }
}
