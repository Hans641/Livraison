import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { of, switchMap } from 'rxjs';
import { PageHeading } from '../../shared/components/page-heading/page-heading';
import { extendedPeriods } from '../../shared/analytics/periods';
import { Button } from '../../shared/components/ui/button/button';
import { Alert, Skeleton } from '../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl } from '../../shared/components/ui/forms/form-field';
import { orderBadges } from '../../shared/components/ui/status-badge/status-badge';
import type { IncidentType, OrderStatus } from '../../core/models/api.models';
import { formatDate, parseDate } from '../commandes/order-view';
import { incidentLabels } from '../incidents/incident-view';
import { loadOrderData } from '../commandes/order-loading';
import { AnalyticsChart } from './analytics-chart';
import { AnalyticsApi } from './analytics-api';
import { distanceMetrics, formatHistoricalMetric, formatNumber, rangeDays, sections, variation, type AnalyticsReport, type Filters, type Metric, type Row, type Section } from './analytics-data';

@Component({
  imports: [PageHeading, Button, Alert, Skeleton, FormField, NativeControl, ReactiveFormsModule, RouterLink, AnalyticsChart],
  templateUrl: './analytics-page.html',
  styleUrl: './analytics-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyticsPage {
  private readonly api = inject(AnalyticsApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly sections = sections;
  protected readonly periods = extendedPeriods;
  protected readonly weekdays = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  protected readonly hours = Array.from({ length: 24 }, (_, hour) => hour);
  protected readonly format = formatNumber;
  protected readonly date = formatDate;
  protected readonly generatedAt = Date.parse;
  protected readonly timestamp = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  protected selectReport(id: string): void {
    const section = sections.find(item => item.id === id);
    if (section) this.choose(section.id, true);
  }
  protected readonly reports = signal(false);
  protected readonly problem = signal('');
  protected readonly exporting = signal(false);
  protected readonly exportProblem = signal('');
  protected readonly query = signal<Filters>({
    section: 'overview', period: 'days30', from: '', to: '', compare: 'previous', refFrom: '', refTo: '',
    zone: '', driver: null, page: 0, sort: 'volume',
  });
  protected readonly form = new FormGroup({
    period: new FormControl('days30', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
    compare: new FormControl('previous', { nonNullable: true }),
    refFrom: new FormControl('', { nonNullable: true }),
    refTo: new FormControl('', { nonNullable: true }),
    zone: new FormControl('', { nonNullable: true }),
    driver: new FormControl<number | null>(null),
  });
  protected readonly state = toSignal(toObservable(this.query).pipe(switchMap(filters => loadOrderData(this.api.report(filters)))));
  protected readonly historicalState = toSignal(toObservable(this.state).pipe(
    switchMap(state => state?.data ? loadOrderData(this.api.historicalDistances(state.data)) : of(undefined)),
  ));
  protected readonly historicalMetrics = computed(() => {
    const data = this.historicalState()?.data;
    return data ? distanceMetrics(data) : [];
  });
  protected readonly formatHistorical = formatHistoricalMetric;
  protected readonly section = computed(() => sections.find(item => item.id === this.query().section) ?? sections[0]);
  protected readonly heatmap = computed(() => new Map(this.state()?.data?.heatmap.map(row => [row.label, row.value])));
  protected readonly heatMax = computed(() => Math.max(1, ...[...this.heatmap().values()].map(value => value ?? 0)));

  protected choose(section: Section, reports = false): void {
    this.reports.set(reports);
    this.exportProblem.set('');
    if (section !== this.query().section) this.query.update(query => ({ ...query, section, page: 0 }));
  }

  protected apply(): void {
    const values = this.form.getRawValue();
    if ((values.period === 'custom' && !this.validRange(values.from, values.to))
        || (values.compare === 'custom' && !this.validRange(values.refFrom, values.refTo))
        || (values.driver !== null && (!Number.isSafeInteger(values.driver) || values.driver < 1))) {
      this.problem.set('Renseignez des dates ordonnées sur 366 jours au maximum et un identifiant de livreur valide.');
      return;
    }
    this.problem.set('');
    this.exportProblem.set('');
    this.query.update(query => ({ ...query, ...values, zone: values.zone.trim(), page: 0 }));
  }

  protected reset(): void {
    this.form.reset();
    this.apply();
  }

  protected move(page: number): void { this.query.update(query => ({ ...query, page })); }
  protected sort(value: 'volume' | 'label'): void { this.query.update(query => ({ ...query, sort: value, page: 0 })); }
  protected retry(): void { this.query.update(query => ({ ...query })); }

  protected comparable(data: AnalyticsReport): boolean {
    return data.reference === null || rangeDays(data.period) === rangeDays(data.reference);
  }

  protected change(metric: Metric, data: AnalyticsReport): string {
    return variation(metric, this.comparable(data) || metric.unit === '%');
  }

  protected label(row: Row, data: AnalyticsReport): string {
    if (data.section === 'incidents') return incidentLabels[row.label as IncidentType] ?? row.label;
    if (data.section === 'overview' || data.section === 'clients') return orderBadges[row.label as OrderStatus]?.label ?? row.label;
    return row.label;
  }

  protected download(): void {
    if (this.exporting() || !this.state()?.data) return;
    const filters = this.query();
    this.exporting.set(true);
    this.exportProblem.set('');
    this.api.export(filters).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'livraison-' + filters.section + '.csv';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.exporting.set(false);
      },
      error: () => {
        this.exporting.set(false);
        this.exportProblem.set('Exportation impossible. Réessayez après avoir vérifié votre connexion.');
      },
    });
  }

  private validRange(from: string, to: string): boolean {
    return !!parseDate(from) && !!parseDate(to) && from <= to && rangeDays({ from, to }) <= 366;
  }
}
