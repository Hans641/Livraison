import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ui-filter-bar',
  template: `
    <div class="ui-filter-bar">
      <div class="ui-cluster"><ng-content select="[filter-tabs]" /></div>
      <div class="ui-filter-controls"><ng-content select="[filter-search]" /><ng-content select="[filter-controls]" /><ng-content select="[filter-action]" /></div>
      <div class="ui-cluster ui-active-filters"><ng-content select="[filter-active]" /><ng-content select="[filter-reset]" /></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterBar {}
