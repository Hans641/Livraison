import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { StatusBadge } from '../../../shared/components/ui/status-badge/status-badge';
import { statusPresentation } from '../order-view';

@Component({
  selector: 'app-order-status',
  imports: [StatusBadge],
  template: '<ui-status-badge [label]="presentation().label" [tone]="presentation().tone" />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderStatusBadge {
  readonly status = input.required<string>();
  protected readonly presentation = computed(() => statusPresentation(this.status()));
}
