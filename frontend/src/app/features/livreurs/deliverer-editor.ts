import { ChangeDetectionStrategy, Component, DestroyRef, DOCUMENT, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, combineLatest, finalize, map, of, switchMap, tap } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import type { Deliverer, DelivererRequest, DelivererStatus } from '../../core/models/api.models';
import { PermissionService } from '../../core/permissions/permission.service';
import { DeliverersApi } from '../../core/services/deliverers.api';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { Button } from '../../shared/components/ui/button/button';
import { Alert, ErrorState, Skeleton } from '../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl } from '../../shared/components/ui/forms/form-field';
import { ConfirmDialog } from '../../shared/components/ui/overlays/confirm-dialog';
import { ToastService } from '../../shared/components/ui/overlays/toast';
import { delivererBadges } from '../../shared/components/ui/status-badge/status-badge';
import { loadOrderData, type OrderLoad } from '../commandes/order-loading';
import { delivererParams, parseDelivererQuery, statuses } from './deliverer-view';

const fields = [
  { key: 'nom', label: 'Nom complet', type: 'text' },
  { key: 'telephone', label: 'Téléphone', type: 'tel' },
  { key: 'vehicule', label: 'Véhicule', type: 'text' },
  { key: 'zoneActivite', label: 'Zone d’intervention', type: 'text' },
] as const;

function requiredText() {
  return new FormControl('', { nonNullable: true, validators: [
    control => String(control.value).trim() ? null : { required: true }, Validators.maxLength(255),
  ] });
}

@Component({
  imports: [RouterLink, PageHeading, Button, Alert, ErrorState, Skeleton, FormField, NativeControl, ReactiveFormsModule, ConfirmDialog],
  templateUrl: './deliverer-editor.html',
  styleUrl: './deliverers.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DelivererEditor {
  private readonly destroy = inject(DestroyRef);
  private readonly api = inject(DeliverersApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly toast = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly browser = inject(DOCUMENT).defaultView;
  private readonly refreshes = new BehaviorSubject(0);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly context = computed(() => delivererParams(parseDelivererQuery(this.params())));
  protected readonly editing = this.route.snapshot.paramMap.has('id');
  protected readonly fields = fields;
  protected readonly statuses = statuses;
  protected readonly badges = delivererBadges;
  protected readonly changed = signal(false);
  protected readonly saving = signal(false);
  protected readonly problem = signal<string | undefined>(undefined);
  protected readonly fieldErrors = signal<Partial<Record<keyof DelivererRequest, string>>>({});
  private readonly discard = viewChild.required('discard', { read: ConfirmDialog });
  private readonly confirmStatus = viewChild.required('confirmStatus', { read: ConfirmDialog });
  private leave?: { result: Promise<boolean>; resolve: (value: boolean) => void };

  protected readonly form = new FormGroup({
    nom: requiredText(), telephone: requiredText(), vehicule: requiredText(), zoneActivite: requiredText(),
    statut: new FormControl<DelivererStatus>('DISPONIBLE', { nonNullable: true,
      validators: [control => statuses.includes(control.value) ? null : { required: true }] }),
    capaciteMaximale: new FormControl<number | null>(null, [
      Validators.required, control => Number.isFinite(control.value) && control.value > 0 ? null : { positive: true },
    ]),
  });
  private initial = JSON.stringify(this.form.getRawValue());
  protected readonly state = toSignal(combineLatest([
    this.route.paramMap.pipe(map(params => params.get('id'))), this.refreshes,
  ]).pipe(switchMap(([id]) => id ? loadOrderData(this.api.get(Number(id))) : of<OrderLoad<Deliverer | null>>({ loading: false, data: null })),
    tap(state => {
      if (!state.data) return;
      const { nom, telephone, vehicule, zoneActivite, statut, capaciteMaximale } = state.data;
      this.form.reset({ nom, telephone, vehicule, zoneActivite, statut, capaciteMaximale }, { emitEvent: false });
      this.initial = JSON.stringify(this.form.getRawValue());
      this.changed.set(false);
    })),
    { initialValue: { loading: true, data: undefined, error: undefined } });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.changed.set(JSON.stringify(this.form.getRawValue()) !== this.initial));
    effect(onCleanup => {
      if (!this.browser || !this.changed()) return;
      const warn = (event: BeforeUnloadEvent) => event.preventDefault();
      this.browser.addEventListener('beforeunload', warn);
      onCleanup(() => this.browser?.removeEventListener('beforeunload', warn));
    });
  }

  protected reload(): void { this.refreshes.next(this.refreshes.value + 1); }
  protected close(): void {
    const courier = this.state().data;
    void this.router.navigate(courier ? ['/livreurs', courier.id] : ['/livreurs'], { queryParams: this.context() });
  }

  mayLeave(next: string): boolean | Promise<boolean> {
    if (next.startsWith('/connexion?') && !this.permissions.can('deliverers.read')) return true;
    if (this.saving()) return false;
    if (!this.changed()) return true;
    if (!this.leave) {
      let finish!: (value: boolean) => void;
      const result = new Promise<boolean>(resolve => { finish = resolve; });
      this.leave = { result, resolve: finish };
      this.discard().open();
    }
    return this.leave.result;
  }

  protected decide(value: boolean): void { this.leave?.resolve(value); this.leave = undefined; }

  protected fieldError(key: keyof DelivererRequest): string | undefined {
    const control = this.form.controls[key];
    const error = this.fieldErrors()[key];
    if (error) return error;
    if (!control.touched) return;
    if (control.hasError('required')) return 'Ce champ est obligatoire.';
    if (control.hasError('positive')) return 'Saisissez un poids strictement positif.';
    if (control.hasError('maxlength')) return 'Utilisez 255 caractères au maximum.';
    return undefined;
  }

  protected save(confirmed = false): void {
    if (this.saving() || !this.permissions.can('deliverers.manage') || this.editing && !this.changed()) return;
    this.form.markAllAsTouched();
    this.problem.set(undefined);
    this.fieldErrors.set({});
    const raw = this.form.getRawValue();
    if (this.form.invalid || raw.capaciteMaximale === null) { this.focusError(); return; }
    const before = this.state().data;
    if (before?.statut === 'EN_LIVRAISON' && raw.statut === 'INDISPONIBLE') {
      this.fieldErrors.set({ statut: 'Un livreur en livraison ne peut pas devenir indisponible.' });
      this.focusError();
      return;
    }
    if (before && before.statut !== raw.statut && !confirmed) {
      this.confirmStatus().open();
      return;
    }
    const request = {
      ...raw, capaciteMaximale: raw.capaciteMaximale, nom: raw.nom.trim(), telephone: raw.telephone.trim(),
      vehicule: raw.vehicule.trim(), zoneActivite: raw.zoneActivite.trim(),
    };
    this.saving.set(true);
    const mutation = before ? this.api.update(before.id, request) : this.api.create(request);
    mutation.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving.set(false))).subscribe({
      next: courier => {
        this.changed.set(false);
        this.saving.set(false);
        this.toast.show({ title: before ? 'Livreur modifié' : 'Livreur créé', tone: 'success' });
        void this.router.navigate(['/livreurs', courier.id], { queryParams: this.context(), replaceUrl: true });
      },
      error: (error: unknown) => {
        const violations: Partial<Record<keyof DelivererRequest, string>> = {};
        if (error instanceof ApiError) {
          for (const detail of error.details) {
            const separator = detail.indexOf(' : ');
            const key = detail.slice(0, separator);
            if (separator > 0 && Object.hasOwn(this.form.controls, key)) violations[key as keyof DelivererRequest] = detail.slice(separator + 3);
          }
        }
        this.fieldErrors.set(violations);
        this.problem.set(error instanceof ApiError ? error.message : 'L’enregistrement a échoué.');
        this.focusError();
      },
    });
  }

  private focusError(): void {
    this.browser?.requestAnimationFrame(() => {
      const root = this.host.nativeElement;
      (root.querySelector<HTMLElement>('[aria-invalid="true"]') ?? root.querySelector<HTMLElement>('[data-editor-error]'))?.focus();
    });
  }
}
