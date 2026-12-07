import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CircleAlert, CircleCheck, CircleX, Inbox, Info, LucideAngularModule, type LucideIconData } from 'lucide-angular';

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'primary';
export const feedbackIcons = { info: Info, success: CircleCheck, warning: CircleAlert, danger: CircleX };

@Component({
  selector: 'ui-spinner',
  host: { '[attr.role]': 'label() ? "status" : null', '[attr.aria-label]': 'label()' },
  template: '<span class="ui-spinner" [attr.data-size]="size()" aria-hidden="true"></span>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Spinner {
  readonly size = input<'small' | 'medium' | 'large'>('medium');
  readonly label = input<string | null>('Chargement');
}

@Component({
  selector: 'ui-skeleton',
  host: { role: 'status', '[attr.aria-label]': 'label()' },
  template: `
    <div class="ui-skeleton-group" [attr.data-kind]="kind()" aria-hidden="true">
      <span class="ui-skeleton"></span><span class="ui-skeleton"></span><span class="ui-skeleton"></span>
      @if (kind() === 'table' || kind() === 'form' || kind() === 'chart') { <span class="ui-skeleton"></span> }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Skeleton {
  readonly kind = input<'text' | 'stat' | 'table' | 'form' | 'chart'>('text');
  readonly label = input('Chargement');
}

@Component({
  selector: 'ui-empty-state',
  imports: [LucideAngularModule],
  template: `
    <div class="ui-state">
      <span class="ui-state-icon"><lucide-icon [img]="icon()" [size]="20" aria-hidden="true" /></span>
      <strong>{{ title() }}</strong><p>{{ description() }}</p>
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyState {
  readonly icon = input<LucideIconData>(Inbox);
  readonly title = input.required<string>();
  readonly description = input<string>();
}

@Component({
  selector: 'ui-error-state',
  imports: [LucideAngularModule],
  template: `
    <div class="ui-state" role="alert">
      <span class="ui-state-icon" data-tone="danger"><lucide-icon [img]="icon" [size]="20" aria-hidden="true" /></span>
      <strong>{{ title() }}</strong><p>{{ message() }}</p>
      @if (retryable()) { <button class="ui-button" type="button" (click)="retry.emit()">Réessayer</button> }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorState {
  protected readonly icon = CircleAlert;
  readonly title = input('Chargement impossible');
  readonly message = input('Réessayez dans quelques instants.');
  readonly retryable = input(false);
  readonly retry = output<void>();
}

@Component({
  selector: 'ui-alert',
  imports: [LucideAngularModule],
  template: `
    <div class="ui-alert" [attr.data-tone]="tone()" [attr.role]="tone() === 'danger' ? 'alert' : null">
      <lucide-icon [img]="icons[tone()]" [size]="16" aria-hidden="true" />
      <div><strong>{{ title() }}</strong><p><ng-content /></p></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Alert {
  protected readonly icons = feedbackIcons;
  readonly title = input.required<string>();
  readonly tone = input<'info' | 'success' | 'warning' | 'danger'>('info');
}
