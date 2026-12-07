import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  template: `
    <section class="surface p-6">
      <h1 class="text-xl font-semibold">{{ title }}</h1>
      <p class="mt-2 text-(--color-text-secondary)">Ce module sera développé lors d’une prochaine étape.</p>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PendingPage {
  protected readonly title = inject(ActivatedRoute).snapshot.title;
}
