import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LucideAngularModule, type LucideIconData } from 'lucide-angular';
import type { DelivererStatus, OrderStatus } from '../../../../core/models/api.models';
import type { Tone } from '../feedback/feedback';

interface StatusPresentation { label: string; tone: Tone }

export const orderBadges = {
  CREEE: { label: 'Créée', tone: 'neutral' },
  ASSIGNEE: { label: 'Assignée', tone: 'info' },
  PRISE_EN_CHARGE: { label: 'Prise en charge', tone: 'info' },
  EN_TRANSIT: { label: 'En transit', tone: 'warning' },
  LIVREE: { label: 'Livrée', tone: 'success' },
  ANNULEE: { label: 'Annulée', tone: 'danger' },
  ECHEC_LIVRAISON: { label: 'Échec de livraison', tone: 'danger' },
  RETOURNEE: { label: 'Retournée', tone: 'primary' },
} satisfies Record<OrderStatus, StatusPresentation>;

export const delivererBadges = {
  DISPONIBLE: { label: 'Disponible', tone: 'success' },
  EN_LIVRAISON: { label: 'En livraison', tone: 'info' },
  INDISPONIBLE: { label: 'Indisponible', tone: 'neutral' },
  PAUSE: { label: 'En pause', tone: 'warning' },
} satisfies Record<DelivererStatus, StatusPresentation>;

@Component({
  selector: 'ui-status-badge',
  imports: [LucideAngularModule],
  template: `
    <span class="ui-badge" [attr.data-tone]="tone()">
      @if (icon()) { <lucide-icon [img]="icon()" [size]="13" aria-hidden="true" /> }
      @else { <span class="ui-badge-dot" aria-hidden="true"></span> }
      {{ label() }}
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadge {
  readonly label = input.required<string>();
  readonly tone = input<Tone>('neutral');
  readonly icon = input<LucideIconData>();
}
