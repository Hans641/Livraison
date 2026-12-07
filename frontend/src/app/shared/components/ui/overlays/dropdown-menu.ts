import { NgTemplateOutlet } from '@angular/common';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, input, output, type TemplateRef } from '@angular/core';
import { ChevronDown, Ellipsis, LucideAngularModule, type LucideIconData } from 'lucide-angular';
import { Button } from '../button/button';

export interface MenuItem {
  id: string;
  label: string;
  icon?: LucideIconData;
  disabled?: boolean;
  destructive?: boolean;
}

@Component({
  selector: 'ui-dropdown-menu',
  imports: [Button, NgTemplateOutlet, CdkMenu, CdkMenuItem, CdkMenuTrigger, LucideAngularModule],
  template: `
    <button uiButton [variant]="triggerContent() ? 'ghost' : iconOnly() ? 'icon' : 'outline'" size="small"
      [class]="triggerClass()" [icon]="hideTriggerIcon() ? undefined : iconOnly() ? more : triggerIcon()"
      [label]="iconOnly() || triggerContent() ? label() : undefined"
      iconPosition="end" [disabled]="disabled()" [loading]="loading()" [cdkMenuTriggerFor]="menu">
      @if (triggerContent(); as content) { <ng-container [ngTemplateOutlet]="content" /> }
      @else if (!iconOnly()) { {{ label() }} }
    </button>
    <ng-template #menu>
      <div class="ui-menu" cdkMenu [attr.aria-label]="label()">
        @for (item of items(); track item.id) {
          <button type="button" cdkMenuItem [cdkMenuItemDisabled]="item.disabled ?? false"
            [class.ui-menu-danger]="item.destructive" (cdkMenuItemTriggered)="selected.emit(item.id)">
            @if (item.icon) { <lucide-icon [img]="item.icon" [size]="16" aria-hidden="true" /> }
            {{ item.label }}
          </button>
        }
      </div>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenu {
  readonly label = input('Actions');
  readonly triggerIcon = input<LucideIconData>(ChevronDown);
  readonly iconOnly = input(false);
  readonly disabled = input(false);
  readonly loading = input(false);
  readonly triggerContent = input<TemplateRef<unknown>>();
  readonly triggerClass = input('');
  readonly hideTriggerIcon = input(false);
  protected readonly more = Ellipsis;
  readonly items = input.required<readonly MenuItem[]>();
  readonly selected = output<string>();
}
