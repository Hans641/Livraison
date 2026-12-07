import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterOutlet],
  template: `<main class="mx-auto grid min-h-dvh w-full max-w-lg content-center px-4 py-8"><router-outlet /></main>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayout {}
