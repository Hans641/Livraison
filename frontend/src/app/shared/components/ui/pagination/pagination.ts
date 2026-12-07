import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ChevronLeft, ChevronRight } from 'lucide-angular';
import { Button } from '../button/button';

export function pageItems(total: number, index: number): (number | 'gap-start' | 'gap-end')[] {
  if (total <= 7) return Array.from({ length: total }, (_, page) => page);
  if (index < 4) return [0, 1, 2, 3, 4, 'gap-end', total - 1];
  if (index >= total - 4) return [0, 'gap-start', total - 5, total - 4, total - 3, total - 2, total - 1];
  return [0, 'gap-start', index - 1, index, index + 1, 'gap-end', total - 1];
}

@Component({
  selector: 'ui-pagination',
  imports: [Button],
  template: `
    <nav class="ui-pagination" aria-label="Pagination">
      <p class="ui-caption">{{ totalItems() }} résultat{{ totalItems() !== 1 ? 's' : '' }}</p>
      <div class="ui-cluster">
        @if (pageSizes().length) {
          <label class="ui-page-size">Par page
            <select class="ui-control" [value]="pageSize()" [disabled]="disabled()" (change)="changeSize($event)">
              @for (size of pageSizes(); track size) { <option [value]="size">{{ size }}</option> }
            </select>
          </label>
        }
        <div class="ui-page-buttons">
          <button uiButton variant="outline" size="small" [icon]="left" label="Page précédente"
            [disabled]="disabled() || pageIndex() <= 0" (click)="go(pageIndex() - 1)"></button>
          @for (item of items(); track item) {
            @if (typeof item === 'number') {
              <button uiButton size="small" [variant]="item === pageIndex() ? 'primary' : 'ghost'"
                [attr.aria-current]="item === pageIndex() ? 'page' : null" [label]="'Page ' + (item + 1)"
                [disabled]="disabled()" (click)="go(item)">{{ item + 1 }}</button>
            } @else { <span aria-hidden="true">…</span> }
          }
          <button uiButton variant="outline" size="small" [icon]="right" label="Page suivante"
            [disabled]="disabled() || pageIndex() >= totalPages() - 1" (click)="go(pageIndex() + 1)"></button>
        </div>
      </div>
    </nav>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pagination {
  readonly pageIndex = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly totalItems = input.required<number>();
  readonly pageSizes = input<readonly number[]>([]);
  readonly disabled = input(false);
  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  protected readonly left = ChevronLeft;
  protected readonly right = ChevronRight;
  protected readonly totalPages = computed(() => this.pageSize() > 0 ? Math.ceil(this.totalItems() / this.pageSize()) : 0);
  protected readonly items = computed(() => pageItems(this.totalPages(), this.pageIndex()));

  protected go(index: number) {
    if (index !== this.pageIndex() && index >= 0 && index < this.totalPages() && !this.disabled()) {
      this.pageChange.emit(index);
    }
  }

  protected changeSize(event: Event) {
    const size = Number((event.target as HTMLSelectElement).value);
    if (!this.disabled() && this.pageSizes().includes(size)) this.pageSizeChange.emit(size);
  }
}
