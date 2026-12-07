import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FileQuestion, LucideAngularModule, ShieldAlert } from 'lucide-angular';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  imports: [RouterLink, LucideAngularModule],
  template: `
    <section class="surface mx-auto grid w-full max-w-md justify-items-start gap-3 p-6 sm:p-8">
      <span class="ui-state-icon">
        <lucide-icon [img]="icon" [size]="20" aria-hidden="true" />
      </span>
      <h1 class="ui-title">{{ title }}</h1>
      <p class="ui-secondary">{{ description }}</p>
      @if (auth.isAuthenticated()) {
        <a class="ui-button" data-variant="outline" routerLink="/dashboard">Retour à la vue d’ensemble</a>
      } @else {
        <a class="ui-button" routerLink="/connexion">Retour à la connexion</a>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouteErrorPage {
  private readonly route = inject(ActivatedRoute).snapshot;
  protected readonly auth = inject(AuthService);
  protected readonly title = this.route.title;
  protected readonly icon = this.route.data['denied'] ? ShieldAlert : FileQuestion;
  protected readonly description = this.route.data['denied']
    ? 'Vous n’avez pas les droits nécessaires pour consulter cette page.'
    : 'La page demandée est introuvable.';
}
