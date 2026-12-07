import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChevronRight, LucideAngularModule } from 'lucide-angular';
import type { Breadcrumb } from '../../../core/navigation/navigation';

@Component({
  selector: 'app-breadcrumbs',
  imports: [RouterLink, LucideAngularModule],
  template: `
    <nav aria-label="Fil d’Ariane" class="shell-breadcrumbs">
      <ol>
        @for (crumb of items(); track $index) {
          <li>
            @if (!$first) { <lucide-icon [img]="separator" [size]="13" aria-hidden="true" /> }
            @if (crumb.path) { <a [routerLink]="crumb.path" [queryParams]="crumb.queryParams">{{ crumb.label }}</a> }
            @else { <span aria-current="page">{{ crumb.label }}</span> }
          </li>
        }
      </ol>
    </nav>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Breadcrumbs {
  readonly items = input.required<readonly Breadcrumb[]>();
  protected readonly separator = ChevronRight;
}
