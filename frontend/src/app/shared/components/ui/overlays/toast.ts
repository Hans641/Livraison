import { ChangeDetectionStrategy, Component, inject, Injectable, signal } from '@angular/core';
import { LucideAngularModule, X } from 'lucide-angular';
import { Button } from '../button/button';
import { feedbackIcons } from '../feedback/feedback';

export interface ToastMessage {
  title: string;
  description?: string;
  tone: keyof typeof feedbackIcons;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private sequence = 0;
  private readonly state = signal<(ToastMessage & { id: number })[]>([]);
  readonly messages = this.state.asReadonly();

  show(message: ToastMessage) {
    const existing = this.messages().find(item => item.title === message.title
      && item.description === message.description && item.tone === message.tone);
    if (existing) return existing.id;
    const id = ++this.sequence;
    this.state.update(items => [...items, { ...message, id }]);
    return id;
  }

  dismiss(id: number) {
    this.state.update(items => items.filter(item => item.id !== id));
  }
}

@Component({
  selector: 'ui-toasts',
  imports: [Button, LucideAngularModule],
  template: `
    <section class="ui-toasts" role="region" aria-label="Notifications" aria-live="polite">
      @for (item of toast.messages(); track item.id) {
        <article class="ui-toast" [attr.role]="item.tone === 'danger' ? 'alert' : null">
          <span [attr.data-tone]="item.tone" class="ui-toast-icon">
            <lucide-icon [img]="icons[item.tone]" [size]="18" aria-hidden="true" />
          </span>
          <div><strong>{{ item.title }}</strong>@if (item.description) { <p class="ui-secondary">{{ item.description }}</p> }</div>
          <button uiButton variant="icon" size="small" [icon]="closeIcon" [label]="'Fermer la notification : ' + item.title"
            (click)="dismiss(item.id, $event)"></button>
        </article>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Toasts {
  protected readonly toast = inject(ToastService);
  protected readonly icons = feedbackIcons;
  protected readonly closeIcon = X;

  protected dismiss(id: number, event: MouseEvent) {
    const button = event.currentTarget;
    if (button instanceof HTMLButtonElement && button.ownerDocument.activeElement === button) {
      const next = button.closest('article')?.nextElementSibling ?? button.closest('article')?.previousElementSibling;
      const focusTarget = next?.querySelector('button') ?? button.closest('section');
      if (focusTarget instanceof HTMLElement) {
        if (focusTarget.tagName === 'SECTION') focusTarget.tabIndex = -1;
        focusTarget.focus();
      }
    }
    this.toast.dismiss(id);
  }
}
