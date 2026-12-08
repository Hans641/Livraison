import { ChangeDetectionStrategy, Component, DOCUMENT, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from './core/auth/auth.service';
import { Spinner } from './shared/components/ui/feedback/feedback';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Spinner],
  styles: [`
    .demo-banner {
      position: fixed; inset: auto 0 max(var(--space-1), env(safe-area-inset-bottom));
      z-index: var(--z-sticky); display: flex; justify-content: center; pointer-events: none;
    }
    .demo-banner span {
      padding: var(--space-1) var(--space-2); border-radius: var(--radius-md);
      background: var(--color-warning-bg); color: var(--color-warning);
      font-size: var(--type-caption); box-shadow: var(--shadow-xs);
    }
  `],
  template: `
    @if (demo) { <aside class="demo-banner" aria-label="Environnement"><span>Démonstration · données synthétiques</span></aside> }
    @if (auth.isInitializing()) {
      <div class="grid min-h-dvh place-items-center"><ui-spinner label="Vérification de la session" size="large" /></div>
    }
    <router-outlet />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly demo = inject(DOCUMENT)
    .querySelector('meta[name="livraison-environment"][content="demo"]') !== null;
  protected readonly auth = inject(AuthService);

  constructor() {
    this.auth.ensureSession().pipe(takeUntilDestroyed()).subscribe();
  }
}
