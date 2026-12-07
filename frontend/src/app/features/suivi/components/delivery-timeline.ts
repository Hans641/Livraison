import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Order } from '../../../core/models/api.models';
import { OrderStatusBadge } from '../../commandes/components/order-status';
import { formatDate } from '../../commandes/order-view';
import { deliveryEvents } from './delivery-events';

@Component({
  selector: 'app-delivery-timeline',
  imports: [OrderStatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: grid; gap: var(--space-3); }
    ol { display: grid; gap: var(--space-3); padding-inline-start: var(--space-4); border-inline-start: 1px solid var(--color-border); }
    li { display: grid; gap: var(--space-1); }
  `],
  template: `
    <h2 class="ui-section-title">Jalons enregistrés</h2>
    @if (showStatus()) { <p class="ui-cluster">Statut actuel <app-order-status [status]="order().statut" /></p> }
    <ol aria-label="Chronologie des jalons">
      @for (event of events(); track event.label) {
        <li><strong>{{ event.label }}</strong><time class="ui-secondary" [attr.datetime]="event.date">{{ date(event.date, true) }}</time></li>
      }
    </ol>
    @if (!events().length) { <p class="ui-secondary">Aucun jalon horodaté.</p> }
  `,
})
export class DeliveryTimeline {
  readonly order = input.required<Order>();
  readonly showStatus = input(true);
  protected readonly events = computed(() => deliveryEvents(this.order()));
  protected readonly date = formatDate;
}
