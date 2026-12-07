import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, PanelLeftClose, PanelLeftOpen, Truck } from 'lucide-angular';
import { PermissionService } from '../../../core/permissions/permission.service';
import { navigation, navigationForRole } from '../../../core/navigation/navigation';
import { Button } from '../../../shared/components/ui/button/button';
import { UserMenu } from '../user-menu/user-menu';
import { SidebarLink } from './sidebar-link';

@Component({
  selector: 'app-sidebar',
  host: { '[class.shell-sidebar-compact]': 'compact()', class: 'shell-sidebar-body' },
  imports: [RouterLink, LucideAngularModule, Button, SidebarLink, UserMenu],
  template: `
    <div class="shell-sidebar-head">
      <a class="shell-brand" [routerLink]="overview" aria-label="Livraison · Vue d’ensemble">
        <span class="shell-brand-mark"><lucide-icon [img]="brand" [size]="20" aria-hidden="true" /></span>
        @if (!compact()) { <span>Livraison</span> }
      </a>
      @if (collapsible()) {
        <button uiButton variant="icon" size="small" [icon]="compact() ? expandIcon : collapseIcon"
          [label]="compact() ? 'Développer la barre latérale' : 'Réduire la barre latérale'"
          aria-controls="desktop-navigation" [attr.aria-expanded]="!compact()" (click)="toggleRequested.emit()"></button>
      }
    </div>
    <nav class="shell-sidebar-nav" aria-label="Navigation principale" [id]="collapsible() ? 'desktop-navigation' : null">
      @for (group of groups(); track group.label) {
        <div class="shell-sidebar-group" role="group" [attr.aria-label]="group.label">
          @if (!compact()) { <p class="shell-group-label" aria-hidden="true">{{ group.label }}</p> }
          @for (item of group.items; track item.id) {
            <app-sidebar-link [label]="item.label" [path]="item.path" [icon]="item.icon" [compact]="compact()" />
          }
        </div>
      }
    </nav>
    <footer class="shell-sidebar-footer"><app-user-menu [compact]="compact()" /></footer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sidebar {
  private readonly permissions = inject(PermissionService);
  readonly compact = input(false);
  readonly collapsible = input(false);
  readonly toggleRequested = output<void>();
  protected readonly groups = computed(() => navigationForRole(this.permissions.roles()[0]));
  protected readonly overview = navigation.overview.path;
  protected readonly brand = Truck;
  protected readonly expandIcon = PanelLeftOpen;
  protected readonly collapseIcon = PanelLeftClose;
}
