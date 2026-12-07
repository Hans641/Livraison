import { ChangeDetectionStrategy, Component, Directive, ElementRef, inject, input, signal } from '@angular/core';
import { Eye, EyeOff, Search, LucideAngularModule } from 'lucide-angular';
import { Button } from '../button/button';

@Component({
  selector: 'ui-form-field',
  host: { class: 'ui-field' },
  template: `
    <label [attr.for]="controlId()">{{ label() }}@if (required()) { <span aria-hidden="true"> *</span> }</label>
    <div class="ui-field-control"><ng-content /></div>
    @if (description()) { <p class="ui-caption" [id]="controlId() + '-hint'">{{ description() }}</p> }
    @if (error()) { <p class="ui-field-error" role="alert" [id]="controlId() + '-error'">{{ error() }}</p> }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormField {
  readonly controlId = input.required<string>();
  readonly label = input.required<string>();
  readonly description = input<string>();
  readonly required = input(false);
  readonly error = input<string>();
}

@Directive({
  selector: 'input[uiInput], textarea[uiInput], select[uiInput], input[uiSearchInput], input[uiPasswordInput], input[uiDateInput], input[uiCheckbox], input[uiRadio], input[uiSwitch]',
  exportAs: 'uiControl',
  host: {
    class: 'ui-control',
    '[attr.id]': 'field?.controlId() ?? controlId()',
    '[attr.aria-invalid]': 'field?.error() ? "true" : null',
    '[attr.aria-describedby]': 'describedBy()',
    '[attr.aria-required]': 'field?.required() ? "true" : null',
    '[attr.role]': 'switchControl ? "switch" : null',
    '[attr.type]': 'managedType()',
  },
})
export class NativeControl {
  private readonly element = inject<ElementRef<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>>(ElementRef).nativeElement;
  protected readonly field = inject(FormField, { optional: true });
  private readonly extraDescription = this.element.getAttribute('aria-describedby');
  private readonly originalType = this.element.getAttribute('type');
  private readonly password = this.element.hasAttribute('uiPasswordInput');
  private readonly search = this.element.hasAttribute('uiSearchInput');
  private readonly date = this.element.hasAttribute('uiDateInput');
  private readonly radio = this.element.hasAttribute('uiRadio');
  private readonly checkbox = this.element.hasAttribute('uiCheckbox');
  protected readonly switchControl = this.element.hasAttribute('uiSwitch');
  readonly controlId = input(this.element.id || undefined);
  readonly revealed = signal(false);

  togglePassword() {
    if (this.password && !this.element.disabled) this.revealed.update(value => !value);
  }

  protected managedType() {
    if (this.password) return this.revealed() ? 'text' : 'password';
    if (this.search) return 'search';
    if (this.date) return 'date';
    if (this.radio) return 'radio';
    if (this.checkbox || this.switchControl) return 'checkbox';
    return this.originalType;
  }

  protected describedBy() {
    const field = this.field;
    if (!field) return this.extraDescription;
    const id = field.controlId();
    return [this.extraDescription, field.description() && id + '-hint', field.error() && id + '-error'].filter(Boolean).join(' ') || null;
  }
}

@Component({
  selector: 'ui-search',
  imports: [LucideAngularModule],
  template: `<div class="ui-search"><lucide-icon [img]="icon" [size]="16" aria-hidden="true" /><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchInput {
  protected readonly icon = Search;
}

@Component({
  selector: 'ui-password',
  imports: [Button],
  template: `
    <div class="ui-password">
      <ng-content />
      <button uiButton variant="icon" size="small" [icon]="control().revealed() ? hide : show"
        [label]="control().revealed() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
        [disabled]="disabled()" (click)="control().togglePassword()"></button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PasswordInput {
  readonly control = input.required<NativeControl>();
  readonly disabled = input(false);
  protected readonly show = Eye;
  protected readonly hide = EyeOff;
}
