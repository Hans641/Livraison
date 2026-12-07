import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-page-heading',
  template: `
    <header class="ui-page-heading">
      <div class="min-w-0">
        <h1 class="ui-title">{{ title() }}</h1>
        @if (description()) { <p class="ui-secondary mt-1">{{ description() }}</p> }
      </div>
      <ng-content select="[page-actions]" />
    </header>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeading {
  readonly title = input.required<string>();
  readonly description = input<string>();
}
