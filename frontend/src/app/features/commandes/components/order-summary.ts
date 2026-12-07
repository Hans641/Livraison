import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CircleCheck, Clock, Package, Truck } from 'lucide-angular';
import type { OrderSummary } from '../../../core/models/api.models';
import { StatCard } from '../../../shared/components/ui/stat-card/stat-card';

@Component({
  selector: 'app-order-summary',
  imports: [StatCard],
  template: `
    <div class="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 lg:grid-cols-4">
      @for (card of (tracking() ? trackingCards : cards); track card.key) {
        <ui-stat-card [label]="card.label" [icon]="card.icon" [loading]="loading()"
          [value]="summary()?.[card.key] ?? null" />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderSummaryCards {
  readonly summary = input<OrderSummary>();
  readonly loading = input(false);
  readonly tracking = input(false);
  protected readonly trackingCards = [
    { key: 'pending', label: 'En attente d’attribution', icon: Clock },
    { key: 'assigned', label: 'Attribuées', icon: Package },
    { key: 'moving', label: 'En cours', icon: Truck },
    { key: 'delivered', label: 'Livrées', icon: CircleCheck },
  ] as const;
  protected readonly cards = [
    { key: 'total', label: 'Total des commandes', icon: Package },
    { key: 'pending', label: 'En attente', icon: Clock },
    { key: 'inProgress', label: 'En cours', icon: Truck },
    { key: 'delivered', label: 'Livrées', icon: CircleCheck },
  ] as const;
}
