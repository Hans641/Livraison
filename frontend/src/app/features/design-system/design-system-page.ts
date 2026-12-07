import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild, type TemplateRef } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideAngularModule, Info, Trash2, SlidersHorizontal, Copy } from 'lucide-angular';
import type { OrderStatus } from '../../core/models/api.models';
import { Button } from '../../shared/components/ui/button/button';
import { DataTable, type RowKey, type TableCell, type TableColumn, type TableSort } from '../../shared/components/ui/data-table/data-table';
import { Alert, EmptyState, ErrorState, Skeleton, Spinner } from '../../shared/components/ui/feedback/feedback';
import { FilterBar } from '../../shared/components/ui/filter-bar/filter-bar';
import { FormField, NativeControl, PasswordInput, SearchInput } from '../../shared/components/ui/forms/form-field';
import * as icons from '../../shared/components/ui/icons';
import { ConfirmDialog } from '../../shared/components/ui/overlays/confirm-dialog';
import { DropdownMenu, type MenuItem } from '../../shared/components/ui/overlays/dropdown-menu';
import { Modal } from '../../shared/components/ui/overlays/modal';
import { Toasts, ToastService } from '../../shared/components/ui/overlays/toast';
import { Tooltip } from '../../shared/components/ui/overlays/tooltip';
import { Pagination } from '../../shared/components/ui/pagination/pagination';
import { StatCard } from '../../shared/components/ui/stat-card/stat-card';
import { delivererBadges, orderBadges, StatusBadge } from '../../shared/components/ui/status-badge/status-badge';
import { Tabs } from '../../shared/components/ui/tabs/tabs';
import { demoRows, type DemoRow } from './demo-data';

@Component({
  imports: [LucideAngularModule, ReactiveFormsModule, Button, FormField, NativeControl, SearchInput, PasswordInput,
    StatusBadge, StatCard, DataTable, Pagination, FilterBar, DropdownMenu, Modal, ConfirmDialog, Tooltip,
    Toasts, Tabs, Skeleton, Spinner, EmptyState, ErrorState, Alert],
  templateUrl: './design-system-page.html',
  styleUrl: './design-system-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DesignSystemPage {
  protected readonly icons = icons;
  protected readonly symbols = { info: Info, filter: SlidersHorizontal, trash: Trash2 };
  protected readonly orderBadges = orderBadges;
  protected readonly orders = Object.values(orderBadges);
  protected readonly deliverers = Object.values(delivererBadges);
  protected readonly toast = inject(ToastService);
  protected readonly palette = [
    { label: 'Primaire', variable: '--color-primary', hex: '#FF632D' },
    { label: 'Texte', variable: '--color-text-primary', hex: '#171717' },
    { label: 'Fond', variable: '--color-background', hex: '#F7F7F7' },
    { label: 'Surface', variable: '--color-surface', hex: '#FFFFFF' },
    { label: 'Bordure', variable: '--color-border', hex: '#E8E8E8' },
  ];
  protected readonly spacing = [4, 8, 12, 16, 20, 24, 32, 40, 48];
  protected readonly skeletons = ['text', 'stat', 'table', 'form'] as const;
  protected readonly email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly notifications = new FormControl(true, { nonNullable: true });
  protected readonly consent = new FormControl(false, { nonNullable: true });
  protected readonly method = new FormControl('standard', { nonNullable: true });
  protected readonly disabledField = new FormControl({ value: 'Champ indisponible', disabled: true }, { nonNullable: true });
  protected readonly status = signal<OrderStatus | null>(null);
  protected readonly query = signal('');
  protected readonly sort = signal<TableSort | undefined>(undefined);
  protected readonly selected = signal<ReadonlySet<RowKey>>(new Set());
  protected readonly page = signal(0);
  protected readonly size = signal(5);
  protected readonly view = signal<'rows' | 'empty' | 'error' | 'loading'>('rows');
  protected readonly tab = signal('description');
  protected readonly loadingButton = signal(false);
  protected readonly keyOf = (row: DemoRow) => row.id;
  private readonly badgeCell = viewChild<TemplateRef<TableCell<DemoRow>>>('badgeCell');
  private readonly actionCell = viewChild<TemplateRef<TableCell<DemoRow>>>('actionCell');
  protected readonly columns = computed<readonly TableColumn<DemoRow>[]>(() => [
    { key: 'id', label: 'Référence', value: row => row.id, sortable: true },
    { key: 'customer', label: 'Client', value: row => row.customer, sortable: true },
    { key: 'route', label: 'Trajet', value: row => row.route },
    { key: 'status', label: 'Statut', template: this.badgeCell() },
    { key: 'price', label: 'Montant', numeric: true, sortable: true, value: row => money.format(row.price) + ' Ar' },
    { key: 'actions', label: 'Actions', template: this.actionCell() },
  ]);
  protected readonly filtered = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('fr');
    const status = this.status();
    const result = demoRows.filter(row =>
      (!status || row.status === status) && (!query || [row.id, row.customer, row.route].some(text => text.toLocaleLowerCase('fr').includes(query))),
    );
    const sort = this.sort();
    if (!sort) return result;
    const direction = sort.direction === 'asc' ? 1 : -1;
    return result.sort((a, b) => direction * (sort.key === 'price' ? a.price - b.price :
      sort.key === 'customer' ? a.customer.localeCompare(b.customer, 'fr') : a.id.localeCompare(b.id)));
  });
  protected readonly rows = computed(() =>
    this.view() === 'empty' ? [] : this.filtered().slice(this.page() * this.size(), (this.page() + 1) * this.size()),
  );
  protected readonly menu: readonly MenuItem[] = [
    { id: 'copy', label: 'Copier la référence', icon: Copy },
    { id: 'preferences', label: 'Préférences', icon: icons.Settings },
    { id: 'delete', label: 'Retirer l’exemple', icon: Trash2, destructive: true },
  ];
  protected readonly rowMenu: readonly MenuItem[] = [{ id: 'copy', label: 'Copier la référence', icon: Copy }];
  protected readonly sortMenu: readonly MenuItem[] = [
    { id: 'id', label: 'Référence' }, { id: 'customer', label: 'Client' }, { id: 'price', label: 'Montant' },
  ];

  protected badgeFor(row: DemoRow) { return orderBadges[row.status]; }

  protected setView(value: string) {
    if (value === 'rows' || value === 'empty' || value === 'loading' || value === 'error') this.view.set(value);
  }

  protected applyQuery(query: string) { this.query.set(query); this.page.set(0); }
  protected applyStatus(status: OrderStatus | null) { this.status.set(status); this.page.set(0); }
  protected applySize(size: number) { this.size.set(size); this.page.set(0); }
  protected applySort(sort: TableSort) { this.sort.set(sort); this.page.set(0); }
  protected resetFilters() { this.search.setValue(''); this.applyQuery(''); this.applyStatus(null); this.sort.set(undefined); }

  protected showToast(title = 'Composant activé') {
    this.toast.show({ title, description: 'Retour de la démonstration.', tone: 'success' });
  }

  protected async copyExample(id = demoRows[0]?.id ?? '') {
    try {
      await navigator.clipboard.writeText(id);
      this.showToast('Référence copiée');
    } catch {
      this.toast.show({ title: 'Copie indisponible', tone: 'warning' });
    }
  }

  protected simulateLoading() {
    this.loadingButton.set(true);
    setTimeout(() => this.loadingButton.set(false), 800);
  }
}

const money = new Intl.NumberFormat('fr', { maximumFractionDigits: 0 });
