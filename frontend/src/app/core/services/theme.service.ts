import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { readPreference, savePreference } from './ui-preference';

const THEME_KEY = 'livraison.ui.theme';
type Theme = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly storage = () => this.document.defaultView?.localStorage;
  private readonly current = signal<Theme>(readPreference(this.storage, THEME_KEY, ['light', 'dark']) ?? 'light');
  readonly theme = this.current.asReadonly();

  constructor() {
    this.document.documentElement.dataset['theme'] = this.current();
  }

  toggle(): void {
    const next = this.current() === 'light' ? 'dark' : 'light';
    this.current.set(next);
    this.document.documentElement.dataset['theme'] = next;
    savePreference(this.storage, THEME_KEY, next);
  }
}
