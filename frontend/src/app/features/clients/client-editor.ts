import { ChangeDetectionStrategy, Component, DestroyRef, DOCUMENT, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, combineLatest, finalize, map, of, switchMap, tap } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import type { Client, ClientRequest } from '../../core/models/api.models';
import { PermissionService } from '../../core/permissions/permission.service';
import { ClientsApi } from '../../core/services/clients.api';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { Button } from '../../shared/components/ui/button/button';
import { Alert, ErrorState, Skeleton } from '../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl } from '../../shared/components/ui/forms/form-field';
import { ConfirmDialog } from '../../shared/components/ui/overlays/confirm-dialog';
import { ToastService } from '../../shared/components/ui/overlays/toast';
import { loadOrderData, type OrderLoad } from '../commandes/order-loading';

const fields = [
  { key: 'nom', label: 'Nom complet', type: 'text' },
  { key: 'telephone', label: 'Téléphone', type: 'tel' },
  { key: 'email', label: 'Adresse électronique', type: 'email' },
  { key: 'adresseParDefaut', label: 'Adresse principale', type: 'text' },
] as const;

function requiredText() {
  return new FormControl('', { nonNullable: true, validators: [
    control => String(control.value).trim() ? null : { required: true }, Validators.maxLength(255),
  ] });
}

@Component({
  imports: [RouterLink, PageHeading, Button, Alert, ErrorState, Skeleton, FormField, NativeControl, ReactiveFormsModule, ConfirmDialog],
  templateUrl: './client-editor.html',
  styleUrl: './clients.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClientEditor {
  private readonly destroy = inject(DestroyRef);
  private readonly api = inject(ClientsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly toast = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly browser = inject(DOCUMENT).defaultView;
  private readonly refreshes = new BehaviorSubject(0);
  protected readonly editing = this.route.snapshot.paramMap.has('id');
  protected readonly fields = fields;
  protected readonly changed = signal(false);
  protected readonly saving = signal(false);
  protected readonly problem = signal<string | undefined>(undefined);
  protected readonly fieldErrors = signal<Partial<Record<keyof ClientRequest, string>>>({});
  private readonly discard = viewChild.required('discard', { read: ConfirmDialog });
  private leave?: { result: Promise<boolean>; resolve: (value: boolean) => void };

  protected readonly form = new FormGroup({
    nom: requiredText(), telephone: requiredText(),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(255)] }),
    adresseParDefaut: new FormControl('', { nonNullable: true, validators: Validators.maxLength(255) }),
  });
  private initial = JSON.stringify(this.form.getRawValue());
  protected readonly state = toSignal(combineLatest([
    this.route.paramMap.pipe(map(params => params.get('id'))), this.refreshes,
  ]).pipe(switchMap(([id]) => id ? loadOrderData(this.api.get(Number(id))) : of<OrderLoad<Client | null>>({ loading: false, data: null })),
    tap(state => {
      if (!state.data) return;
      const { nom, telephone, email, adresseParDefaut } = state.data;
      this.form.reset({ nom, telephone, email: email ?? '', adresseParDefaut: adresseParDefaut ?? '' }, { emitEvent: false });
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
    const client = this.state().data;
    void this.router.navigate(client ? ['/clients', client.id] : ['/clients']);
  }

  mayLeave(next: string): boolean | Promise<boolean> {
    if (next.startsWith('/connexion?') && !this.permissions.can('clients.read')) return true;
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

  protected fieldError(key: keyof ClientRequest): string | undefined {
    const control = this.form.controls[key];
    const error = this.fieldErrors()[key];
    if (error) return error;
    if (!control.touched) return;
    if (control.hasError('required')) return 'Ce champ est obligatoire.';
    if (control.hasError('email')) return 'Saisissez une adresse électronique valide.';
    if (control.hasError('maxlength')) return 'Utilisez 255 caractères au maximum.';
    return undefined;
  }

  protected save(): void {
    if (this.saving() || !this.permissions.can('clients.manage') || this.editing && !this.changed()) return;
    this.form.markAllAsTouched();
    this.problem.set(undefined);
    this.fieldErrors.set({});
    const raw = this.form.getRawValue();
    if (this.form.invalid) { this.focusError(); return; }
    const before = this.state().data;
    const request: ClientRequest = {
      nom: raw.nom.trim(), telephone: raw.telephone.trim(),
      email: raw.email.trim() || null, adresseParDefaut: raw.adresseParDefaut.trim() || null,
    };
    this.saving.set(true);
    const mutation = before ? this.api.update(before.id, request) : this.api.create(request);
    mutation.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving.set(false))).subscribe({
      next: client => {
        this.changed.set(false);
        this.saving.set(false);
        this.toast.show({ title: before ? 'Client modifié' : 'Client créé', tone: 'success' });
        void this.router.navigate(['/clients', client.id], { replaceUrl: true });
      },
      error: (error: unknown) => {
        const violations: Partial<Record<keyof ClientRequest, string>> = {};
        if (error instanceof ApiError) {
          for (const detail of error.details) {
            const separator = detail.indexOf(' : ');
            const key = detail.slice(0, separator);
            if (separator > 0 && Object.hasOwn(this.form.controls, key)) violations[key as keyof ClientRequest] = detail.slice(separator + 3);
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
