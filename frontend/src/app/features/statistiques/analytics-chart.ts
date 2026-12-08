import { ChangeDetectionStrategy, Component, computed, effect, input, signal, viewChild, type ElementRef } from '@angular/core';
import { chartTooltip, loadChart } from '../../shared/analytics/chart-library';
import { formatNumber, type Row } from './analytics-data';

@Component({
  selector: 'app-analytics-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    .plot { height: 255px; overflow: hidden; }
    canvas { max-inline-size: 100%; }
    table { width: 100%; border-collapse: collapse; }
    td, th { padding: var(--space-2); text-align: start; border-bottom: 1px solid var(--color-border); }
    summary { cursor: pointer; }
    .chart-key { display: flex; align-items: center; gap: var(--space-2); }
    .chart-key::before { content: ""; width: var(--space-2); height: var(--space-2); border-radius: 2px; background: var(--color-primary); }
    .chart-key.reference::before { background: var(--color-info); }
  `],
  template: `
    @if (current().length || reference().length) {
      <div class="ui-cluster ui-caption">
        <span class="chart-key">Période sélectionnée</span>
        @if (reference().length) { <span class="chart-key reference">Référence</span> }
      </div>
      <div class="plot"><canvas #canvas aria-hidden="true"></canvas></div>
      @if (error()) { <p class="ui-caption">Graphique indisponible. Le tableau reste consultable.</p> }
      <details [open]="error()">
        <summary>Consulter les valeurs</summary>
        <table>
          <caption class="sr-only">Séries de la période et de la référence</caption>
          <thead><tr><th scope="col">Série</th><th scope="col">Date ou mois</th><th scope="col">Valeur</th></tr></thead>
          <tbody>
            @for (row of current(); track row.label) { <tr><td>Période sélectionnée</td><td>{{ row.label }}</td><td>{{ format(row.value) }}</td></tr> }
            @for (row of reference(); track row.label) { <tr><td>Référence</td><td>{{ row.label }}</td><td>{{ format(row.value) }}</td></tr> }
          </tbody>
        </table>
      </details>
    } @else { <p class="ui-secondary">Aucune activité sur les périodes sélectionnées.</p> }
  `,
})
export class AnalyticsChart {
  readonly current = input.required<readonly Row[]>();
  readonly reference = input.required<readonly Row[]>();
  protected readonly format = formatNumber;
  protected readonly error = signal(false);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly series = computed(() => [
    { label: 'Période sélectionnée', rows: this.current(), token: '--color-primary' },
    { label: 'Référence', rows: this.reference(), token: '--color-info' },
  ].filter(series => series.rows.length));

  constructor() {
    effect(cleanup => {
      const canvas = this.canvas()?.nativeElement;
      const series = this.series();
      if (!canvas || !series.length) return;
      const root = canvas.ownerDocument.documentElement;
      const view = canvas.ownerDocument.defaultView;
      if (!view) return;
      let active = true;
      let chart: { destroy(): void } | undefined;
      const draw = async () => {
        try {
          const Chart = await loadChart();
          if (!active) return;
          chart?.destroy();
          const css = view.getComputedStyle(root);
          const color = (name: string) => css.getPropertyValue(name).trim();
          const labels = [...new Set(series.flatMap(item => item.rows.map(row => row.label)))].sort();
          chart = new Chart(canvas, {
            type: 'bar',
            data: { labels, datasets: series.map(item => {
              const values = new Map(item.rows.map(row => [row.label, row.value]));
              return { label: item.label, backgroundColor: color(item.token), data: labels.map(label => values.get(label) ?? null),
                borderRadius: 3, maxBarThickness: 24 };
            }) },
            options: { animation: false, responsive: true, maintainAspectRatio: false, color: color('--color-text-secondary'),
              plugins: { tooltip: chartTooltip(color) },
              scales: { x: { ticks: { maxTicksLimit: 6, maxRotation: 0 }, grid: { display: false } },
                y: { beginAtZero: true, grid: { color: color('--color-border') } } } },
          });
          this.error.set(false);
        } catch {
          if (active) this.error.set(true);
        }
      };
      const observer = new MutationObserver(() => void draw());
      observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
      void draw();
      cleanup(() => { active = false; observer.disconnect(); chart?.destroy(); });
    });
  }
}
