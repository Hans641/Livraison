import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ArrowDownRight, ArrowUpRight, LucideAngularModule, Minus, type LucideIconData } from 'lucide-angular';
import { Skeleton } from '../feedback/feedback';

export interface StatTrend {
  label: string;
  direction: 'up' | 'down' | 'flat';
  sentiment: 'favorable' | 'unfavorable' | 'neutral';
}

@Component({
  selector: 'ui-stat-card',
  imports: [LucideAngularModule, Skeleton],
  template: `
    <article class="ui-stat" [attr.aria-busy]="loading()">
      <header>
        @if (icon()) { <span class="ui-stat-icon"><lucide-icon [img]="icon()" [size]="17" aria-hidden="true" /></span> }
        <h3>{{ label() }}</h3>
      </header>
      @if (loading()) { <ui-skeleton kind="stat" /> }
      @else {
        <div class="ui-stat-value">
          @if (value() == null) { <span aria-label="Indisponible">—</span> }
          @else { <span class="ui-numeric">{{ value() }}</span> }
          @if (trend(); as change) {
            <span class="ui-stat-trend" [attr.data-tone]="tones[change.sentiment]">
              <lucide-icon [img]="directions[change.direction]" [size]="14" aria-hidden="true" />{{ change.label }}
            </span>
          }
        </div>
      }
      @if (description()) { <p class="ui-caption">{{ description() }}</p> }
    </article>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input<string | number | null>(null);
  readonly icon = input<LucideIconData>();
  readonly trend = input<StatTrend>();
  readonly description = input<string>();
  readonly loading = input(false);
  protected readonly directions = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus };
  protected readonly tones = { favorable: 'success', unfavorable: 'danger', neutral: 'neutral' };
}
