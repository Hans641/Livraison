import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  template: `
    <section class="surface p-6">
      <h1 class="text-xl font-semibold">{{ title }}</h1>
      <a class="mt-4 inline-block underline underline-offset-4" routerLink="/connexion">Retour à la connexion</a>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouteErrorPage {
  protected readonly title = inject(ActivatedRoute).snapshot.title;
}
