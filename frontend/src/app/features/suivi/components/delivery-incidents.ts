import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { combineLatest, switchMap } from 'rxjs';
import type { IncidentType } from '../../../core/models/api.models';
import { OrdersApi } from '../../../core/services/orders.api';
import { Button } from '../../../shared/components/ui/button/button';
import { Alert } from '../../../shared/components/ui/feedback/feedback';
import { StatusBadge } from '../../../shared/components/ui/status-badge/status-badge';
import { loadOrderData } from '../../commandes/order-loading';
import { formatDate } from '../../commandes/order-view';

const incidentLabels: Record<IncidentType, string> = {
  CLIENT_ABSENT: 'Client absent',
  ADRESSE_INCORRECTE: 'Adresse incorrecte',
  COLIS_ENDOMMAGE: 'Colis endommagé',
  VEHICULE_EN_PANNE: 'Véhicule en panne',
  REFUS_CLIENT: 'Refus du client',
};

@Component({
  selector: 'app-delivery-incidents',
  imports: [Button, Alert, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: grid; gap: var(--space-3); overflow-wrap: anywhere; }
    li { padding-block: var(--space-2); border-block-end: 1px solid var(--color-border); }
  `],
  template: `
    <h2 class="ui-section-title">Incidents signalés</h2>
    @if (state(); as result) {
      @if (result.loading) {
        <p role="status" class="ui-secondary">Chargement des incidents…</p>
      } @else if (result.error; as error) {
        <ui-alert title="Incidents indisponibles" tone="warning">{{ error.message }}</ui-alert>
        <button uiButton variant="outline" (click)="load(page().index)">Réessayer</button>
      } @else if (result.data; as incidents) {
        <ul>
          @for (incident of incidents.content; track incident.id) {
            <li>
              <div class="ui-cluster">
                <strong>{{ labels[incident.type] }}</strong>
                <ui-status-badge [label]="incident.resolution?.trim() ? 'Résolu' : 'Non résolu'"
                  [tone]="incident.resolution?.trim() ? 'success' : 'warning'" />
              </div>
              <time class="ui-caption" [attr.datetime]="incident.date">{{ date(incident.date, true) }}</time>
              @if (incident.description) { <p>{{ incident.description }}</p> }
              @if (incident.resolution) { <p class="ui-secondary">{{ incident.resolution }}</p> }
            </li>
          } @empty { <li class="ui-secondary">Aucun incident signalé.</li> }
        </ul>
        @if (incidents.totalPages > 1 || incidents.number > 0) {
          <div class="ui-cluster">
            <button uiButton variant="outline" size="small" [disabled]="incidents.first" (click)="load(incidents.number - 1)">Précédents</button>
            <span class="ui-caption">Page {{ incidents.number + 1 }} sur {{ incidents.totalPages || 1 }}</span>
            <button uiButton variant="outline" size="small" [disabled]="incidents.last" (click)="load(incidents.number + 1)">Suivants</button>
          </div>
        }
      }
    }
  `,
})
export class DeliveryIncidents {
  private readonly api = inject(OrdersApi);
  readonly orderId = input.required<number>();
  protected readonly page = signal({ index: 0 });
  protected readonly labels = incidentLabels;
  protected readonly date = formatDate;
  protected readonly state = toSignal(combineLatest([
    toObservable(this.orderId), toObservable(this.page),
  ]).pipe(switchMap(([id, page]) => loadOrderData(this.api.incidents(id, { page: page.index, size: 5 })))));

  protected load(index: number): void { this.page.set({ index }); }
}
