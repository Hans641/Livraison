import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { LogOut, Moon, Sun } from 'lucide-angular';
import { AuthService } from '../../../core/auth/auth.service';
import type { Role } from '../../../core/models/api.models';
import { ThemeService } from '../../../core/services/theme.service';
import { Skeleton } from '../../../shared/components/ui/feedback/feedback';
import { DropdownMenu, type MenuItem } from '../../../shared/components/ui/overlays/dropdown-menu';
import { ToastService } from '../../../shared/components/ui/overlays/toast';

const roleLabels: Record<Role, string> = {
  ADMIN: 'Administrateur',
  MANAGER: 'Responsable',
  OPERATOR: 'Opérateur',
  USER: 'Utilisateur',
};

@Component({
  selector: 'app-user-menu',
  imports: [DropdownMenu, Skeleton],
  template: `
    @if (user(); as account) {
      <ng-template #profile>
        <span class="shell-avatar" aria-hidden="true">{{ initials(account.username) }}</span>
        @if (!compact()) {
          <span class="shell-account-text">
            <strong>{{ account.username }}</strong>
            <span>{{ roles[account.role] }}</span>
          </span>
        }
      </ng-template>
      <ui-dropdown-menu [label]="'Menu utilisateur : ' + account.username + ' — ' + roles[account.role]"
        [items]="items()" [triggerContent]="profile" [hideTriggerIcon]="compact()" triggerClass="shell-account-trigger"
        (selected)="select($event)" />
    } @else {
      <ui-skeleton kind="text" label="Chargement du compte" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserMenu {
  private readonly auth = inject(AuthService);
  private readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  private readonly signingOut = signal(false);
  readonly compact = input(false);
  protected readonly user = this.auth.currentUser;
  protected readonly roles = roleLabels;
  protected readonly items = computed<readonly MenuItem[]>(() => [
    this.theme.theme() === 'light'
      ? { id: 'theme', label: 'Activer le thème sombre', icon: Moon }
      : { id: 'theme', label: 'Activer le thème clair', icon: Sun },
    { id: 'logout', label: 'Se déconnecter', icon: LogOut, disabled: this.signingOut() },
  ]);

  protected initials(username: string): string {
    const parts = username.trim().split(/[\s._@-]+/).filter(Boolean);
    const first = parts[0];
    if (!first) return '?';
    return (parts[1] ? first.slice(0, 1) + parts[1].slice(0, 1) : first.slice(0, 2)).toLocaleUpperCase('fr');
  }

  protected async select(id: string): Promise<void> {
    if (id === 'theme') {
      this.theme.toggle();
      return;
    }
    if (id !== 'logout' || this.signingOut()) return;
    this.signingOut.set(true);
    try {
      await firstValueFrom(this.auth.logout());
      await this.router.navigateByUrl('/connexion');
    } catch {
      this.toasts.show({ title: 'Déconnexion indisponible', description: 'Réessayez dans quelques instants.', tone: 'danger' });
    } finally {
      this.signingOut.set(false);
    }
  }
}
