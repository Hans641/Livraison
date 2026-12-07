import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideAngularModule, type LucideIconData } from 'lucide-angular';
import { Spinner } from '../feedback/feedback';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'icon';
export type ButtonSize = 'small' | 'medium' | 'large';

@Component({
  selector: 'button[uiButton]',
  imports: [LucideAngularModule, Spinner],
  host: {
    class: 'ui-button',
    '[attr.data-variant]': 'variant()',
    '[attr.data-size]': 'size()',
    '[type]': 'type()',
    '[disabled]': 'unavailable()',
    '[attr.aria-label]': 'label()',
    '[attr.aria-busy]': 'loading() ? "true" : null',
  },
  template: `
    @if (icon() && iconPosition() === 'start') {
      <span class="ui-button-icon" aria-hidden="true">
        @if (loading()) { <ui-spinner size="small" [label]="null" /> }
        @else { <lucide-icon [img]="icon()" [size]="16" /> }
      </span>
    }
    <ng-content />
    @if (icon() && iconPosition() === 'end') {
      <span class="ui-button-icon" aria-hidden="true">
        @if (loading()) { <ui-spinner size="small" [label]="null" /> }
        @else { <lucide-icon [img]="icon()" [size]="16" /> }
      </span>
    }
    @if (!icon() && loading()) { <span class="ui-button-progress" aria-hidden="true"></span> }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Button {
  readonly variant = input<ButtonVariant>('secondary');
  readonly size = input<ButtonSize>('medium');
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly icon = input<LucideIconData>();
  readonly iconPosition = input<'start' | 'end'>('start');
  readonly label = input<string>();
  readonly disabled = input(false);
  readonly loading = input(false);
  protected readonly unavailable = computed(() => this.disabled() || this.loading());
}
