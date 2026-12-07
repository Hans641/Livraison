import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EmptyState } from './ui/feedback/feedback';
import { PageHeading } from './page-heading/page-heading';
import { navigation, type NavigationId } from '../../core/navigation/navigation';

@Component({
  imports: [PageHeading, EmptyState],
  template: `
    <app-page-heading [title]="title" />
    <section class="surface mt-5 p-4 sm:p-8" aria-label="État du module">
      <ui-empty-state [icon]="icon" title="Module en préparation"
        description="Ce module sera développé lors d’une prochaine étape." />
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PendingPage {
  private readonly route = inject(ActivatedRoute).snapshot;
  protected readonly title = this.route.title ?? '';
  protected readonly icon = navigation[this.route.data['section'] as NavigationId].icon;
}
