import { BreakpointObserver } from '@angular/cdk/layout';
import { computed, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { readPreference, savePreference } from './ui-preference';

const MOBILE = '(width < 768px)';
const TABLET = '(768px <= width < 1280px)';
const SIDEBAR_KEY = 'livraison.ui.sidebar';

@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly document = inject(DOCUMENT);
  private readonly storage = () => this.document.defaultView?.localStorage;
  private readonly preference = signal(readPreference(this.storage, SIDEBAR_KEY, ['expanded', 'collapsed'] as const));
  private readonly viewport = toSignal(
    this.breakpoints.observe([MOBILE, TABLET]).pipe(map(state => ({
      mobile: state.breakpoints[MOBILE] === true,
      tablet: state.breakpoints[TABLET] === true,
    }))),
    { initialValue: { mobile: this.breakpoints.isMatched(MOBILE), tablet: this.breakpoints.isMatched(TABLET) } },
  );

  readonly mobile = computed(() => this.viewport().mobile);
  readonly collapsed = computed(() => this.preference() ? this.preference() === 'collapsed' : this.viewport().tablet);

  toggleSidebar(): void {
    const value = this.collapsed() ? 'expanded' : 'collapsed';
    this.preference.set(value);
    savePreference(this.storage, SIDEBAR_KEY, value);
  }
}
