import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { type LucideIconData } from 'lucide-angular';
import { Button } from '../button/button';

@Component({
  selector: 'ui-tooltip',
  imports: [Button],
  template: `
    <span class="ui-tooltip-anchor" (mouseenter)="enter()" (mouseleave)="hover.set(false)">
      <button uiButton variant="outline" size="small" [icon]="icon()" [attr.aria-describedby]="tooltipId()"
        (focus)="focusIn()" (blur)="focused.set(false)" (keydown.escape)="dismissed.set(true)">
        <ng-content />
      </button>
      <span class="ui-tooltip" role="tooltip" [id]="tooltipId()" [hidden]="!visible()">{{ text() }}</span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Tooltip {
  readonly tooltipId = input.required<string>();
  readonly text = input.required<string>();
  readonly icon = input<LucideIconData>();
  protected readonly hover = signal(false);
  protected readonly focused = signal(false);
  protected readonly dismissed = signal(false);
  protected readonly visible = computed(() => !this.dismissed() && (this.hover() || this.focused()));

  protected enter() { this.dismissed.set(false); this.hover.set(true); }
  protected focusIn() { this.dismissed.set(false); this.focused.set(true); }
}
