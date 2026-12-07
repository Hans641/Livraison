import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output, type TemplateRef } from '@angular/core';

export interface TabItem {
  id: string;
  label: string;
  panel?: TemplateRef<unknown>;
}

@Component({
  selector: 'ui-tabs',
  imports: [NgTemplateOutlet],
  template: `
    <div class="ui-tabs" role="tablist" [attr.aria-label]="label()" (keydown)="navigate($event)">
      @for (tab of items(); track tab.id) {
        <button type="button" role="tab" [id]="groupId() + '-tab-' + tab.id"
          [attr.aria-controls]="groupId() + '-panel-' + tab.id" [attr.aria-selected]="tab.id === activeId()"
          [tabIndex]="tab.id === activeId() ? 0 : -1" (click)="activeIdChange.emit(tab.id)">{{ tab.label }}</button>
      }
    </div>
    @for (tab of items(); track tab.id) {
      <div role="tabpanel" [id]="groupId() + '-panel-' + tab.id" [attr.aria-labelledby]="groupId() + '-tab-' + tab.id"
        [hidden]="tab.id !== activeId()" [attr.tabindex]="tab.panel && tab.id === activeId() ? 0 : null">
        @if (tab.id === activeId() && tab.panel) { <ng-container [ngTemplateOutlet]="tab.panel" /> }
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Tabs {
  readonly groupId = input.required<string>();
  readonly label = input.required<string>();
  readonly items = input.required<readonly TabItem[]>();
  readonly activeId = input.required<string>();
  readonly activeIdChange = output<string>();

  protected navigate(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const items = this.items();
    if (!items.length) return;
    const index = items.findIndex(tab => tab.id === this.activeId());
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
      (index + (event.key === 'ArrowLeft' ? -1 : 1) + items.length) % items.length;
    const tab = items[next];
    if (!tab) return;
    event.preventDefault();
    if (event.currentTarget instanceof HTMLElement) {
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]').item(next)?.focus();
    }
    this.activeIdChange.emit(tab.id);
  }
}
