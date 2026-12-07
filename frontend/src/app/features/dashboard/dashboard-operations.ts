import { ChangeDetectionStrategy, Component, computed, input, viewChild, type TemplateRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataTable, type TableCell, type TableColumn } from '../../shared/components/ui/data-table/data-table';
import { StatusBadge } from '../../shared/components/ui/status-badge/status-badge';
import { OrderStatusBadge } from '../commandes/components/order-status';
import { formatAmount, formatDate } from '../commandes/order-view';
import { incidentLabels } from '../incidents/incident-view';
import type { DashboardPulse, RecentOrder } from './dashboard-data';

@Component({
  selector: 'app-dashboard-operations',
  imports: [RouterLink, DataTable, StatusBadge, OrderStatusBadge],
  styleUrl: './dashboard.css',
  templateUrl: './dashboard-operations.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardOperations {
  readonly pulse = input.required<DashboardPulse>();
  readonly financials = input(false);
  protected readonly labels = incidentLabels;
  protected readonly date = formatDate;
  protected readonly rowKey = (order: RecentOrder) => order.id;
  private readonly reference = viewChild<TemplateRef<TableCell<RecentOrder>>>('reference');
  private readonly status = viewChild<TemplateRef<TableCell<RecentOrder>>>('status');
  protected readonly columns = computed<readonly TableColumn<RecentOrder>[]>(() => [
    { key: 'numero', label: 'Référence', template: this.reference() },
    { key: 'client', label: 'Client', value: order => order.client },
    { key: 'zone', label: 'Zone', value: order => order.zone },
    { key: 'date', label: 'Création', value: order => formatDate(order.date) },
    { key: 'statut', label: 'Statut', template: this.status() },
    ...(this.financials() ? [{ key: 'prix', label: 'Montant', numeric: true, value: (order: RecentOrder) => formatAmount(order.prix) }] : []),
  ]);
}
