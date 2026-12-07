import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { SlidersHorizontal } from 'lucide-angular';
import { Button } from '../button/button';

@Component({
  selector: 'ui-filter-bar',
  imports: [Button],
  template: `
    <div class="ui-filter-bar">
      <div class="ui-cluster"><ng-content select="[filter-tabs]" /></div>
      <div class="ui-filter-controls"><ng-content select="[filter-search]" /><ng-content select="[filter-action]" /></div>
      @if (disclosureId(); as id) {
        <button uiButton variant="outline" class="ui-filter-disclosure" [icon]="filterIcon"
          [attr.aria-controls]="id" [attr.aria-expanded]="expanded()" (click)="expanded.update(value => !value)">
          {{ expanded() ? 'Masquer les filtres' : 'Afficher les filtres' }}
        </button>
      }
      <div class="ui-filter-controls" [attr.id]="disclosureId()" [class.ui-filter-disclosed]="disclosureId()"
        [class.ui-filter-expanded]="expanded()"><ng-content select="[filter-controls]" /></div>
      <div class="ui-cluster ui-active-filters"><ng-content select="[filter-active]" /><ng-content select="[filter-reset]" /></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterBar {
  readonly disclosureId = input<string>();
  protected readonly expanded = signal(false);
  protected readonly filterIcon = SlidersHorizontal;
}
