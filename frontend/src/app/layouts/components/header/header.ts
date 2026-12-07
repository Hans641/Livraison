import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Menu } from 'lucide-angular';
import { Button } from '../../../shared/components/ui/button/button';

@Component({
  selector: 'app-shell-header',
  imports: [Button],
  template: `
    <header class="shell-header">
      @if (mobile()) {
        <button uiButton variant="icon" [icon]="menuIcon" label="Ouvrir la navigation"
          aria-haspopup="dialog" [attr.aria-expanded]="menuOpen()" (click)="menuRequested.emit()"></button>
      }
      <span class="shell-header-title">{{ title() }}</span>
      <ng-content select="[header-actions]" />
    </header>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellHeader {
  readonly title = input.required<string>();
  readonly mobile = input(false);
  readonly menuOpen = input(false);
  readonly menuRequested = output<void>();
  protected readonly menuIcon = Menu;
}
