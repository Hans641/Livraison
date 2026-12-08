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
    ol { display: grid; gap: var(--space-3); padding: 0; }
    li { position: relative; display: grid; gap: var(--space-1); padding-inline-start: var(--space-6); }
    li::before {
      content: ""; position: absolute; inset: .35rem auto auto .25rem;
      inline-size: var(--space-2); block-size: var(--space-2); border-radius: 50%;
      border: 1px solid var(--color-control-border); background: var(--color-surface);
    }
    li:not(:last-child)::after {
      content: ""; position: absolute; inset: .85rem auto calc(-1 * var(--space-3) - .35rem) .47rem;
      border-inline-start: 1px solid var(--color-border);
    }
    li:last-child::before { border-color: var(--color-primary-ink); background: var(--color-primary-ink); }
    time { font-variant-numeric: tabular-nums; }
  `],
  template: `
    <h2 class="ui-section-title">Jalons enregistrés</h2>
    @if (showStatus()) { <p class="ui-cluster">Statut actuel <app-order-status [status]="order().statut" /></p> }
    @if (events().length) {
      <ol aria-label="Chronologie des jalons" role="list">
        @for (event of events(); track event.label) {
          <li><strong>{{ event.label }}</strong><time class="ui-secondary" [attr.datetime]="event.date">{{ date(event.date, true) }}</time></li>
        }
      </ol>
    } @else { <p class="ui-secondary">Aucun jalon horodaté.</p> }
  `,
})
export class DeliveryTimeline {
  readonly order = input.required<Order>();
  readonly showStatus = input(true);
  protected readonly events = computed(() => deliveryEvents(this.order()));
  protected readonly date = formatDate;
}
