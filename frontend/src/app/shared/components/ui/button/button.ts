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
    @if (loading()) { <ui-spinner size="small" [label]="null" /> }
    @else if (icon() && iconPosition() === 'start') { <lucide-icon [img]="icon()" [size]="16" aria-hidden="true" /> }
    <ng-content />
    @if (!loading() && icon() && iconPosition() === 'end') { <lucide-icon [img]="icon()" [size]="16" aria-hidden="true" /> }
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
