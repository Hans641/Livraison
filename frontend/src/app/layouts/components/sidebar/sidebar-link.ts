import { CdkConnectedOverlay, CdkOverlayOrigin, type ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, type IsActiveMatchOptions } from '@angular/router';
import { LucideAngularModule, type LucideIconData } from 'lucide-angular';

@Component({
  selector: 'app-sidebar-link',
  host: { class: 'shell-sidebar-link-host' },
  imports: [RouterLink, RouterLinkActive, LucideAngularModule, CdkConnectedOverlay, CdkOverlayOrigin],
  template: `
    <a class="shell-sidebar-link" cdkOverlayOrigin #anchor="cdkOverlayOrigin"
      [routerLink]="path()" routerLinkActive="shell-link-active" [routerLinkActiveOptions]="matchOptions"
      ariaCurrentWhenActive="location" [attr.aria-label]="label()"
      (mouseenter)="hover.set(true)" (mouseleave)="hover.set(false)"
      (focus)="focused.set(true)" (blur)="focused.set(false)"
      (keydown.escape)="dismissed.set(true)" (focusin)="dismissed.set(false)" (pointerenter)="dismissed.set(false)">
      <lucide-icon [img]="icon()" [size]="18" aria-hidden="true" />
      @if (!compact()) { <span>{{ label() }}</span> }
    </a>
    <ng-template cdkConnectedOverlay [cdkConnectedOverlayOrigin]="anchor"
      [cdkConnectedOverlayOpen]="compact() && !dismissed() && (hover() || focused())"
      [cdkConnectedOverlayPositions]="positions" [cdkConnectedOverlayPush]="true">
      <span class="shell-link-hint" aria-hidden="true">{{ label() }}</span>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarLink {
  readonly label = input.required<string>();
  readonly path = input.required<string>();
  readonly icon = input.required<LucideIconData>();
  readonly compact = input(false);
  protected readonly hover = signal(false);
  protected readonly focused = signal(false);
  protected readonly dismissed = signal(false);
  protected readonly matchOptions: IsActiveMatchOptions = {
    paths: 'subset', queryParams: 'ignored', matrixParams: 'ignored', fragment: 'ignored',
  };
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'end', originY: 'center', overlayX: 'start', overlayY: 'center', offsetX: 8 },
    { originX: 'start', originY: 'center', overlayX: 'end', overlayY: 'center', offsetX: -8 },
  ];
}
