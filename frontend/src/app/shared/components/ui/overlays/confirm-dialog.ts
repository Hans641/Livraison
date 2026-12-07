import { ChangeDetectionStrategy, Component, input, output, viewChild } from '@angular/core';
import { Button } from '../button/button';
import { Modal } from './modal';

@Component({
  selector: 'ui-confirm-dialog',
  imports: [Modal, Button],
  template: `
    <ui-modal [title]="title()" (closed)="closed.emit($event)">
      <p class="ui-secondary">{{ description() }}</p>
      <div dialog-actions class="ui-cluster">
        <button uiButton variant="outline" (click)="close()">Annuler</button>
        <button uiButton variant="danger" (click)="close(true)">{{ actionLabel() }}</button>
      </div>
    </ui-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
  private readonly modal = viewChild.required(Modal);
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly actionLabel = input('Confirmer');
  readonly closed = output<boolean>();

  open() { this.modal().open(); }
  protected close(confirmed = false) { this.modal().close(confirmed); }
}
