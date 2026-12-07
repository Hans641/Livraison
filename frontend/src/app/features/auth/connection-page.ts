import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LucideAngularModule, Truck } from 'lucide-angular';

@Component({
  imports: [LucideAngularModule],
  template: `
    <section class="surface mx-auto w-full max-w-sm p-6">
      <lucide-icon [img]="truck" [size]="24" color="var(--color-primary)" aria-hidden="true" />
      <h1 class="mt-3 text-xl font-semibold">Connexion</h1>
      <p class="mt-2 text-(--color-text-secondary)">
        La connexion à l’espace Angular sera disponible à l’étape d’authentification.
      </p>
      <a class="mt-4 inline-block underline underline-offset-4" href="/login">Ouvrir la connexion Spring</a>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionPage {
  protected readonly truck = Truck;
}
