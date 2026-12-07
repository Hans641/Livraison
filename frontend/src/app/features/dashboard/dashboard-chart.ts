import { ChangeDetectionStrategy, Component, computed, effect, input, signal, viewChild, type ElementRef } from '@angular/core';
import type { ActivityDay, DashboardActivity } from './dashboard-data';
import { orderBadges } from '../../shared/components/ui/status-badge/status-badge';
import { formatDate, orderStatuses } from '../commandes/order-view';

let chartLibrary: Promise<typeof import('chart.js').Chart> | undefined;
const loadChart = () => chartLibrary ??= import('chart.js').then(library => {
  library.Chart.register(library.BarController, library.BarElement, library.CategoryScale, library.LinearScale,
    library.DoughnutController, library.ArcElement, library.Tooltip);
  return library.Chart;
});

@Component({
  selector: 'app-dashboard-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: block; min-width: 0; }
    .chart-area { position: relative; height: 230px; overflow: hidden; }
    canvas { max-inline-size: 100%; }
    .chart-status { width: min(210px, 100%); height: 165px; margin-inline: auto; }
    table { width: 100%; font-variant-numeric: tabular-nums; }
    td, th { text-align: start; padding: var(--space-1) var(--space-2); }
    summary { cursor: pointer; }
    .chart-legend { display: grid; gap: var(--space-1); }
    .chart-legend li { display: flex; justify-content: space-between; gap: var(--space-2); }
    .series-mark { width: 10px; height: 10px; border-radius: 3px; background: var(--color-primary); }
    .series-delivered { background: var(--color-info); }
  `],
  template: `
    @if (mode() === 'activity') {
      <div class="ui-stack">
        <div class="ui-cluster ui-caption" aria-label="Séries">
          <span class="ui-cluster"><span class="series-mark" aria-hidden="true"></span> Commandes créées</span>
          <span class="ui-cluster"><span class="series-mark series-delivered" aria-hidden="true"></span> Livraisons terminées</span>
        </div>
        @if (hasActivity()) {
          <div class="chart-area"><canvas #canvas aria-hidden="true"></canvas></div>
        } @else { <p class="ui-secondary py-5">Aucune activité pour cette période.</p> }
        @if (chartError()) { <p class="ui-secondary">Graphique indisponible. Consultez le tableau des données.</p> }
        <details [open]="chartError()"><summary class="ui-caption">Voir les données quotidiennes</summary>
          <table aria-label="Activité quotidienne">
            <thead><tr><th scope="col">Jour</th><th scope="col">Créées</th><th scope="col">Livrées</th></tr></thead>
            <tbody>@for (day of days(); track day.date) { <tr><td>{{ date(day.date) }}</td><td>{{ day.created }}</td><td>{{ day.delivered }}</td></tr> }</tbody>
          </table>
        </details>
      </div>
    } @else if (distribution().length) {
      <div class="chart-area chart-status"><canvas #canvas aria-hidden="true"></canvas></div>
      <p class="ui-caption text-center">{{ statusTotal() }} commandes</p>
      <ul class="chart-legend mt-2" aria-label="Commandes par statut">
        @for (entry of distribution(); track entry.label) {
          <li><span class="ui-cluster"><span class="series-mark" aria-hidden="true" [style.background]="entry.color"></span>{{ entry.label }}</span>
            <strong>{{ entry.count }} <span class="ui-caption">· {{ entry.percentage }} %</span></strong></li>
        }
      </ul>
    } @else { <p class="ui-secondary py-5">Aucune commande créée pour cette période.</p> }
  `,
})
export class DashboardChart {
  readonly mode = input.required<'activity' | 'status'>();
  readonly activity = input.required<DashboardActivity>();
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  protected readonly chartError = signal(false);
  protected readonly date = formatDate;
  protected readonly days = computed(() => this.activity().days);
  protected readonly hasActivity = computed(() => this.days().some(day => day.created > 0 || day.delivered > 0));
  protected readonly statusTotal = computed(() => Object.values(this.activity().statuses).reduce((sum, count) => sum + count, 0));
  protected readonly distribution = computed(() => {
    const counts = this.activity().statuses;
    const total = this.statusTotal();
    const colors = ['--color-primary', '--color-info', '--color-primary-ink', '--color-warning',
      '--color-success', '--color-danger', '--color-text-muted', '--color-text-secondary'];
    return orderStatuses.flatMap((status, index) => {
      const count = counts[status] ?? 0;
      if (!count || !total) return [];
      const token = colors[index] ?? '--color-primary';
      return [{ label: orderBadges[status].label, count, percentage: Math.round(count * 1000 / total) / 10,
        token, color: 'var(' + token + ')' }];
    });
  });

  constructor() {
    effect(cleanup => {
      const canvas = this.canvas()?.nativeElement;
      if (!canvas) return;
      const snapshot = this.activity();
      const status = this.mode() === 'status';
      const distribution = this.distribution();
      const root = canvas.ownerDocument.documentElement;
      const view = canvas.ownerDocument.defaultView;
      if (!view) return;
      let chart: { destroy(): void } | undefined;
      let cancelled = false;
      const redraw = async () => {
        try {
          const ChartEngine = await loadChart();
          if (cancelled) return;
          chart?.destroy();
          const styles = view.getComputedStyle(root);
          const token = (key: string) => styles.getPropertyValue(key).trim();
          const options = {
            responsive: true, maintainAspectRatio: false, animation: false as const,
            color: token('--color-text-secondary'),
            font: { family: view.getComputedStyle(canvas).fontFamily },
          };
          chart = status ? new ChartEngine(canvas, {
            type: 'doughnut',
            data: { labels: distribution.map(row => row.label),
              datasets: [{ data: distribution.map(row => row.count), backgroundColor: distribution.map(row => token(row.token)), borderWidth: 0 }] },
            options: { ...options, cutout: '65%' },
          }) : new ChartEngine(canvas, {
            type: 'bar',
            data: { labels: snapshot.days.map(day => formatDate(day.date)), datasets: this.series(snapshot.days, token) },
            options: { ...options, scales: {
              y: { beginAtZero: true, grid: { color: token('--color-border') }, ticks: { precision: 0 } },
              x: { grid: { display: false }, ticks: { maxTicksLimit: 8, maxRotation: 0 } },
            } },
          });
          this.chartError.set(false);
        } catch {
          if (!cancelled) this.chartError.set(true);
        }
      };
      const observer = new MutationObserver(() => { void redraw(); });
      observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
      void redraw();
      cleanup(() => { cancelled = true; observer.disconnect(); chart?.destroy(); });
    });
  }

  private series(days: readonly ActivityDay[], token: (name: string) => string) {
    return [
      { label: 'Créées', data: days.map(day => day.created), backgroundColor: token('--color-primary'), borderRadius: 3, maxBarThickness: 24 },
      { label: 'Livrées', data: days.map(day => day.delivered), backgroundColor: token('--color-info'), borderRadius: 3, maxBarThickness: 24 },
    ];
  }
}
