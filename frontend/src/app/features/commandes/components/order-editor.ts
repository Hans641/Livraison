import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { BookOpenCheck, Save } from 'lucide-angular';
import { distinctUntilChanged, finalize, of, startWith, switchMap, timer } from 'rxjs';
import { ApiError } from '../../../core/http/api-error';
import type { Client, Order } from '../../../core/models/api.models';
import { PermissionService } from '../../../core/permissions/permission.service';
import { OrdersApi } from '../../../core/services/orders.api';
import { Button } from '../../../shared/components/ui/button/button';
import { Alert } from '../../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl } from '../../../shared/components/ui/forms/form-field';
import { makeOrderForm, estimatePayload, orderPayload, type OrderField, type OrderForm } from '../order-form-model';
import { loadOrderData, type OrderLoad } from '../order-loading';
import { orderPriorities, priorities } from '../order-view';
import { ClientSelector } from './client-selector';
import { OrderRecap } from './order-recap';

@Component({
  selector: 'app-order-editor',
  imports: [ReactiveFormsModule, Button, FormField, NativeControl, Alert, ClientSelector, OrderRecap],
  templateUrl: './order-editor.html',
  styleUrl: './order-editor.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderEditor implements OnInit {
  private readonly api = inject(OrdersApi);
  private readonly permissions = inject(PermissionService);
  private readonly destroy = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly order = input<Order>();
  readonly initialClient = input<Client>();
  readonly saved = output<Order>();
  readonly cancel = output<void>();

  protected form!: OrderForm;
  protected readonly client = signal<Client | null>(null);
  protected readonly value = signal(makeOrderForm().getRawValue());
  protected readonly busy = signal(false);
  protected readonly changed = signal(false);
  protected readonly failure = signal<ApiError | undefined>(undefined);
  protected readonly fieldErrors = signal<Partial<Record<OrderField, string>>>({});
  protected readonly priorities = priorities;
  protected readonly prioritiesList = orderPriorities;
  protected readonly finance = computed(() => this.permissions.can('finance.read'));
  protected readonly clients = computed(() => this.permissions.can('clients.read'));
  protected readonly saveIcon = Save;
  protected readonly createIcon = BookOpenCheck;

  private readonly estimateInput = computed(() => this.finance() ? estimatePayload(this.value()) : undefined);
  private readonly estimateRetry = signal(0);
  protected readonly estimate = toSignal(toObservable(computed(() => ({
    request: this.estimateInput(), retry: this.estimateRetry(),
  }))).pipe(
    distinctUntilChanged((left, right) => left.retry === right.retry &&
      left.request?.distance === right.request?.distance && left.request?.poids === right.request?.poids &&
      left.request?.volume === right.request?.volume && left.request?.priorite === right.request?.priorite),
    switchMap(({ request }) => request ? timer(350).pipe(
      switchMap(() => loadOrderData(this.api.estimate(request))),
      startWith<OrderLoad<{ estimation: number }>>({ loading: true }),
    ) : of(undefined)),
  ));

  ngOnInit(): void {
    this.form = makeOrderForm(this.order());
    const initialClient = this.initialClient();
    if (!this.order() && initialClient) {
      this.client.set(initialClient);
      this.form.controls.clientId.setValue(initialClient.id, { emitEvent: false });
    }
    const initial = this.form.getRawValue();
    const initialSnapshot = JSON.stringify(initial);
    this.value.set(initial);
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => {
      const current = this.form.getRawValue();
      this.changed.set(JSON.stringify(current) !== initialSnapshot);
      const previous = this.value();
      this.fieldErrors.update(errors => {
        const remaining = { ...errors };
        for (const field of Object.keys(remaining) as OrderField[]) {
          if (current[field] !== previous[field]) delete remaining[field];
        }
        return remaining;
      });
      this.value.set(current);
    });
  }

  hasChanges(): boolean { return this.changed(); }
  isSaving(): boolean { return this.busy(); }
  protected retryEstimate(): void { this.estimateRetry.update(value => value + 1); }

  protected selectClient(client: Client | null): void {
    this.client.set(client);
    this.form.controls.clientId.setValue(client?.id ?? null);
    this.form.controls.clientId.markAsTouched();
  }

  protected error(field: OrderField): string | undefined {
    const control = this.form.controls[field];
    return this.fieldErrors()[field] ?? (control.touched ? this.validationMessage(field) : undefined);
  }

  protected save(): void {
    const order = this.order();
    if (this.busy() || !this.permissions.can(order ? 'orders.update' : 'orders.create')) return;
    if (order && !this.changed()) return;
    this.failure.set(undefined);
    this.fieldErrors.set({});
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.focusError();
      return;
    }

    const values = this.form.getRawValue();
    const body = orderPayload(values, order);
    if (!body) return;
    const request = order ? this.api.update(order.id, body)
      : values.clientId !== null ? this.api.create({ ...body, clientId: values.clientId }) : undefined;
    if (!request) return;
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: saved => {
        this.changed.set(false);
        this.busy.set(false);
        this.saved.emit(saved);
      },
      error: (error: unknown) => {
        const problem = error instanceof ApiError ? error : new ApiError(0, 'L’enregistrement a échoué.');
        const fields: Partial<Record<OrderField, string>> = {};
        for (const detail of problem.details) {
          const separator = detail.indexOf(' : ');
          const key = detail.slice(0, separator);
          if (separator > 0 && Object.hasOwn(this.form.controls, key)) {
            fields[key as OrderField] = detail.slice(separator + 3);
          }
        }
        if (!order && problem.status === 404) {
          this.selectClient(null);
          fields.clientId = 'Ce client est introuvable. Sélectionnez un autre client.';
        }
        this.fieldErrors.set(fields);
        this.failure.set(problem);
        this.focusError();
      },
    });
  }

  private validationMessage(field: OrderField): string | undefined {
    const errors = this.form.controls[field].errors;
    if (errors?.['required']) return field === 'clientId' ? 'Sélectionnez un client.' : 'Ce champ est obligatoire.';
    if (errors?.['positive']) return 'Saisissez un nombre strictement positif.';
    if (errors?.['maxlength']) return 'Utilisez 255 caractères au maximum.';
    if (errors?.['dateTime']) return 'Saisissez une date et une heure valides.';
    return undefined;
  }

  private focusError(): void {
    this.host.nativeElement.ownerDocument.defaultView?.requestAnimationFrame(() => {
      const first = this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?? this.host.nativeElement.querySelector<HTMLElement>('[data-save-error]');
      first?.focus();
    });
  }
}
