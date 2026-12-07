import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AlertCircle, CheckCircle2, Clock, Package, RefreshCw } from 'lucide-angular';
import { of, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { PermissionService } from '../../core/permissions/permission.service';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { Button } from '../../shared/components/ui/button/button';
import { Alert, Skeleton } from '../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl } from '../../shared/components/ui/forms/form-field';
import { StatCard } from '../../shared/components/ui/stat-card/stat-card';
import { loadOrderData } from '../commandes/order-loading';
import { formatAmount, formatDate, parseDate } from '../commandes/order-view';
import { compare, DashboardApi } from './dashboard-data';
import { periods, type DateFilter, type Period } from '../../shared/analytics/periods';
import { DashboardChart } from './dashboard-chart';
import { DashboardOperations } from './dashboard-operations';

@Component({
  imports: [RouterLink, PageHeading, Button, Alert, Skeleton, FormField, NativeControl, StatCard, ReactiveFormsModule,
    DashboardChart, DashboardOperations],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly api = inject(DashboardApi);
  protected readonly auth = inject(AuthService);
  protected readonly permissions = inject(PermissionService);
  protected readonly operational = computed(() => this.permissions.can('orders.read'));
  protected readonly periods = periods;
  protected readonly calendar = new FormGroup({
    period: new FormControl<Period>('week', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }), to: new FormControl('', { nonNullable: true }),
  });
  protected readonly custom = signal(false);
  protected readonly invalid = signal('');
  private readonly filter = signal<DateFilter>({ period: 'week' });
  private readonly revision = signal(0);
  protected readonly activity = toSignal(toObservable(computed(() => ({
    active: this.operational(), filter: this.filter(), revision: this.revision(),
  }))).pipe(switchMap(({ active, filter }) => active ? loadOrderData(this.api.activity(filter)) : of(undefined))));
  protected readonly pulse = toSignal(toObservable(computed(() => ({
    active: this.operational(), revision: this.revision(),
  }))).pipe(switchMap(({ active }) => active ? loadOrderData(this.api.pulse()) : of(undefined))));
  protected readonly icons = { created: Package, delivered: CheckCircle2, pending: Clock, incidents: AlertCircle, refresh: RefreshCw };
  protected readonly date = formatDate;
  protected readonly amount = formatAmount;
  protected readonly compare = compare;
  protected readonly periodText = computed(() => {
    const data = this.activity()?.data;
    return data ? `${formatDate(data.from)} – ${formatDate(data.to)}` : '';
  });

  protected select(): void {
    const value = this.calendar.controls.period.value;
    this.custom.set(value === 'custom');
    this.invalid.set('');
    if (value !== 'custom') this.filter.set({ period: value });
  }
  protected apply(): void {
    const from = parseDate(this.calendar.controls.from.value);
    const to = parseDate(this.calendar.controls.to.value);
    const today = this.activity()?.data?.today;
    if (!from || !to || from > to || today && to > today ||
        (Date.parse(to) - Date.parse(from)) / 86_400_000 >= 93) {
      this.invalid.set('Choisissez une période valide de 93 jours au maximum.');
      return;
    }
    this.invalid.set('');
    this.filter.set({ period: 'custom', from, to });
  }
  protected retryActivity(): void { this.filter.update(value => ({ ...value })); }
  protected refresh(): void { this.revision.update(value => value + 1); }
}
