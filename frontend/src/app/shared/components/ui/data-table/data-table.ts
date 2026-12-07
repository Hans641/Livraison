import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, type TemplateRef } from '@angular/core';
import { ArrowDown, ArrowDownUp, ArrowUp, LucideAngularModule } from 'lucide-angular';
import { EmptyState, ErrorState, Skeleton } from '../feedback/feedback';

export type RowKey = string | number;
export interface TableCell<T> { $implicit: T; row: T }
export interface TableColumn<T> {
  key: string;
  label: string;
  sortable?: boolean;
  numeric?: boolean;
  value?: (row: T) => string | number | null;
  template?: TemplateRef<TableCell<T>>;
}
export interface TableSort { key: string; direction: 'asc' | 'desc' }

@Component({
  selector: 'ui-data-table',
  imports: [NgTemplateOutlet, LucideAngularModule, EmptyState, ErrorState, Skeleton],
  template: `
    <div class="ui-table-scroll" role="region" [attr.aria-label]="label()" tabindex="0" [class.ui-table-sticky]="sticky()">
      <table class="ui-table" [attr.aria-busy]="loading()">
        <caption class="sr-only">{{ label() }}</caption>
        <thead><tr>
          @if (selectable()) {
            <th scope="col" class="ui-table-check">
              <input type="checkbox" aria-label="Sélectionner les lignes de cette page"
                [checked]="allSelected()" [indeterminate]="someSelected() && !allSelected()"
                [disabled]="loading() || !!error() || !rows().length" (change)="toggleVisible($event)" />
            </th>
          }
          @for (column of columns(); track column.key) {
            <th scope="col" [class.ui-table-number]="column.numeric"
              [attr.aria-sort]="sort()?.key === column.key ? (sort()?.direction === 'asc' ? 'ascending' : 'descending') : null">
              @if (column.sortable) {
                <button class="ui-sort" type="button" (click)="changeSort(column.key)">
                  {{ column.label }}
                  <lucide-icon [img]="sortIcon(column.key)" [size]="14" aria-hidden="true" />
                </button>
              } @else { {{ column.label }} }
            </th>
          }
        </tr></thead>
        <tbody>
          @if (loading()) {
            <tr><td [attr.colspan]="columnCount()"><ui-skeleton kind="table" /></td></tr>
          } @else if (error()) {
            <tr><td [attr.colspan]="columnCount()"><ui-error-state [message]="error() ?? ''" [retryable]="true" (retry)="retry.emit()" /></td></tr>
          } @else {
            @for (row of rows(); track rowKey()(row)) {
              <tr [class.ui-table-selected]="selectable() && selected().has(rowKey()(row))">
                @if (selectable()) {
                  <td class="ui-table-check">
                    <input type="checkbox" [attr.aria-label]="'Sélectionner ' + rowLabel()(row)"
                      [checked]="selected().has(rowKey()(row))" (change)="toggleRow(row, $event)" />
                  </td>
                }
                @for (column of columns(); track column.key) {
                  <td [class.ui-table-number]="column.numeric">
                    @if (column.template; as template) {
                      <ng-container [ngTemplateOutlet]="template" [ngTemplateOutletContext]="{ $implicit: row, row }" />
                    } @else { {{ column.value?.(row) ?? '—' }} }
                  </td>
                }
              </tr>
            } @empty {
              <tr><td [attr.colspan]="columnCount()"><ui-empty-state [title]="emptyLabel()" /></td></tr>
            }
          }
        </tbody>
      </table>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataTable<T> {
  readonly label = input.required<string>();
  readonly columns = input.required<readonly TableColumn<T>[]>();
  readonly rows = input.required<readonly T[]>();
  readonly rowKey = input.required<(row: T) => RowKey>();
  readonly rowLabel = input<(row: T) => string>(row => String(this.rowKey()(row)));
  readonly sort = input<TableSort>();
  readonly selected = input<ReadonlySet<RowKey>>(new Set());
  readonly selectable = input(false);
  readonly sticky = input(false);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly emptyLabel = input('Aucun résultat');
  readonly sortChange = output<TableSort>();
  readonly selectionChange = output<ReadonlySet<RowKey>>();
  readonly retry = output<void>();

  protected readonly columnCount = computed(() => this.columns().length + Number(this.selectable()));
  protected readonly someSelected = computed(() => this.rows().some(row => this.selected().has(this.rowKey()(row))));
  protected readonly allSelected = computed(() => this.rows().length > 0 && this.rows().every(row => this.selected().has(this.rowKey()(row))));

  protected sortIcon(key: string) {
    const sort = this.sort();
    return sort?.key === key ? sort.direction === 'asc' ? ArrowUp : ArrowDown : ArrowDownUp;
  }

  protected changeSort(key: string) {
    const sort = this.sort();
    this.sortChange.emit({ key, direction: sort?.key === key && sort.direction === 'asc' ? 'desc' : 'asc' });
  }

  protected toggleVisible(event: Event) {
    this.updateSelection(this.rows(), (event.target as HTMLInputElement).checked);
  }

  protected toggleRow(row: T, event: Event) {
    this.updateSelection([row], (event.target as HTMLInputElement).checked);
  }

  private updateSelection(rows: readonly T[], checked: boolean) {
    const updated = new Set(this.selected());
    for (const row of rows) {
      const key = this.rowKey()(row);
      if (checked) updated.add(key);
      else updated.delete(key);
    }
    this.selectionChange.emit(updated);
  }
}
