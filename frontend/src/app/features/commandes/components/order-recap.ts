import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Button } from '../../../shared/components/ui/button/button';
import type { OrderFormValue } from '../order-form-model';
import type { OrderLoad } from '../order-loading';
import { formatAmount, formatDate, priorities } from '../order-view';

@Component({
  selector: 'app-order-recap',
  imports: [Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: block; min-width: 0; padding: var(--space-5); }
    dl { display: grid; gap: var(--space-3); overflow-wrap: anywhere; }
    dd { margin: 0; }
    .price { background: var(--color-background); border-radius: var(--radius-md); padding: var(--space-3); }
  `],
  template: `
    <h2 class="ui-section-title">Récapitulatif</h2>
    <dl>
      <div><dt class="ui-caption">Client</dt><dd>{{ client() || '—' }}</dd></div>
      <div><dt class="ui-caption">Destination</dt><dd>{{ value().adresseLivraison || '—' }} @if (value().zone) { · {{ value().zone }} }</dd></div>
      <div><dt class="ui-caption">Livraison prévue</dt><dd>{{ date(value().datePrevue, true) }}</dd></div>
      <div><dt class="ui-caption">Priorité</dt><dd>{{ priorities[value().priorite] }}</dd></div>
      <div><dt class="ui-caption">Colis</dt><dd>{{ value().poids ?? '—' }} kg · {{ value().volume ?? '—' }} m³</dd></div>
      <div><dt class="ui-caption">Distance</dt><dd>{{ value().distance ?? '—' }} km</dd></div>
      @if (financial()) {
        <div class="price" aria-live="polite">
          <dt class="ui-caption">Frais de livraison estimés</dt>
          <dd>
            @if (estimate()?.loading) { Calcul en cours… }
            @else if (estimate()?.error) {
              Estimation indisponible.
              <button uiButton variant="outline" size="small" (click)="retry.emit()">Réessayer l’estimation</button>
            } @else if (estimate()?.data; as result) {
              <strong class="ui-numeric">{{ amount(result.estimation) }}</strong>
            } @else { Renseignez la distance, le poids et le volume. }
          </dd>
        </div>
        @if (previousPrice() != null) {
          <div><dt class="ui-caption">Montant enregistré</dt><dd>{{ amount(previousPrice()) }}</dd></div>
        }
      }
    </dl>
  `,
})
export class OrderRecap {
  readonly value = input.required<OrderFormValue>();
  readonly client = input<string>();
  readonly financial = input(false);
  readonly previousPrice = input<number | null>();
  readonly estimate = input<OrderLoad<{ estimation: number }>>();
  readonly retry = output<void>();
  protected readonly amount = formatAmount;
  protected readonly date = formatDate;
  protected readonly priorities = priorities;
}
