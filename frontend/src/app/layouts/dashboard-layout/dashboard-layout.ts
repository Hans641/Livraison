import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { managementRoles } from '../../core/permissions/management';

@Component({
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="min-h-screen md:grid md:grid-cols-[13rem_1fr]">
      <aside class="border-(--color-border) bg-(--color-sidebar) p-4 md:border-r">
        <a class="font-semibold" routerLink="/dashboard">Livraison</a>
        <nav aria-label="Navigation principale" class="mt-4 flex flex-wrap gap-1 md:flex-col">
          @for (link of links(); track link.path) {
            <a
              class="rounded-md px-2 py-1.5 hover:bg-(--color-background)"
              [routerLink]="link.path"
              routerLinkActive="font-semibold"
              ariaCurrentWhenActive="page"
            >{{ link.label }}</a>
          }
        </nav>
      </aside>
      <main class="min-w-0 p-4 md:p-6"><router-outlet /></main>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardLayout {
  private readonly user = inject(AuthService).user;
  protected readonly links = computed(() => {
    const role = this.user()?.role;
    const management = role !== undefined && managementRoles.includes(role);
    return [
      { path: '/dashboard', label: 'Tableau de bord' },
      { path: '/commandes', label: 'Commandes' },
      { path: '/suivi', label: 'Suivi' },
      { path: '/clients', label: 'Clients' },
      ...(management ? [{ path: '/livreurs', label: 'Livreurs' }] : []),
      { path: '/incidents', label: 'Incidents' },
      ...(management ? [{ path: '/statistiques', label: 'Statistiques' }] : []),
    ];
  });
}
