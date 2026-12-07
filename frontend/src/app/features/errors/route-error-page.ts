import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  template: `
    <main class="mx-auto max-w-lg p-6">
      <h1 class="text-xl font-semibold">{{ title }}</h1>
      <a class="mt-4 inline-block underline underline-offset-4" routerLink="/connexion">Retour à la connexion</a>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouteErrorPage {
  protected readonly title = inject(ActivatedRoute).snapshot.title;
}
