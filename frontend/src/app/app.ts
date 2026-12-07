import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from './core/auth/auth.service';
import { Spinner } from './shared/components/ui/feedback/feedback';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Spinner],
  template: `
    @if (auth.isInitializing()) {
      <div class="grid min-h-dvh place-items-center"><ui-spinner label="Vérification de la session" size="large" /></div>
    }
    <router-outlet />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly auth = inject(AuthService);

  constructor() {
    this.auth.ensureSession().pipe(takeUntilDestroyed()).subscribe();
  }
}
