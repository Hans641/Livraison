import { Dialog, DialogModule, type DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, output, TemplateRef, viewChild } from '@angular/core';
import { X } from 'lucide-angular';
import { Button } from '../button/button';

@Component({
  selector: 'ui-modal, ui-drawer',
  imports: [Button, DialogModule],
  template: `
    <ng-template #panel>
      <section class="ui-dialog" [class.ui-drawer-panel]="drawer()" [class.ui-drawer-start]="drawer() && drawerSide() === 'start'">
        <header><h2>{{ title() }}</h2>
          <button uiButton variant="icon" size="small" label="Fermer" [icon]="closeIcon" (click)="close()"></button>
        </header>
        <div class="ui-dialog-content"><ng-content /></div>
        <footer><ng-content select="[dialog-actions]" /></footer>
      </section>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Modal {
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly panel = viewChild.required<TemplateRef<unknown>>('panel');
  private ref?: DialogRef<boolean>;
  readonly title = input.required<string>();
  readonly drawer = input(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.localName === "ui-drawer");
  readonly drawerSide = input<'start' | 'end'>('end');
  readonly drawerWidth = input('min(100vw, 28rem)');
  readonly opened = output<void>();
  readonly closed = output<boolean>();
  protected readonly closeIcon = X;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.ref?.close());
  }

  open() {
    if (this.ref) return;
    const drawer = this.drawer();
    const position = this.overlay.position().global();
    this.ref = this.dialog.open<boolean>(this.panel(), {
      ariaLabel: this.title(),
      role: 'dialog',
      ariaModal: true,
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      backdropClass: 'ui-overlay-backdrop',
      width: drawer ? this.drawerWidth() : 'min(calc(100vw - 2rem), 32rem)',
      maxWidth: '100vw',
      maxHeight: '100dvh',
      positionStrategy: drawer ? (this.drawerSide() === 'start' ? position.left() : position.right()).top() : position.centerHorizontally().centerVertically(),
    });
    this.ref.closed.subscribe(result => {
      this.ref = undefined;
      this.closed.emit(result === true);
    });
    this.opened.emit();
  }

  close(confirmed = false) {
    this.ref?.close(confirmed);
  }
}
