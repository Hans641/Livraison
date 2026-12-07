import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, signal, ViewEncapsulation, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationSkipped, Router, RouterOutlet, type ActivatedRouteSnapshot } from '@angular/router';
import { filter, map } from 'rxjs';
import { breadcrumbsFor, navigation, type NavigationId } from '../../core/navigation/navigation';
import { PermissionService } from '../../core/permissions/permission.service';
import { delivererParams, parseDelivererQuery } from '../../features/livreurs/deliverer-view';
import { listParams, parseOrdersQuery } from '../../features/commandes/order-view';
import { LayoutService } from '../../core/services/layout.service';
import { Modal } from '../../shared/components/ui/overlays/modal';
import { Toasts } from '../../shared/components/ui/overlays/toast';
import { Breadcrumbs } from '../components/breadcrumbs/breadcrumbs';
import { ShellHeader } from '../components/header/header';
import { Sidebar } from '../components/sidebar/sidebar';

function lastRoute(root: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return root.firstChild ? lastRoute(root.firstChild) : root;
}

@Component({
  imports: [RouterOutlet, Modal, Toasts, Breadcrumbs, ShellHeader, Sidebar],
  template: `
    <div class="shell-frame" [class.shell-compact]="layout.collapsed()" [class.shell-mobile-open]="drawerOpen()">
      <a href="#contenu-principal" class="shell-skip" (click)="skipToContent($event)">Aller au contenu principal</a>
      @if (!layout.mobile()) {
        <aside class="shell-sidebar" aria-label="Barre latérale">
          <app-sidebar [collapsible]="true" [compact]="layout.collapsed()" (toggleRequested)="layout.toggleSidebar()" />
        </aside>
      }
      <div class="shell-workspace">
        <app-shell-header [title]="title()" [mobile]="layout.mobile()" [menuOpen]="drawerOpen()" (menuRequested)="drawer.open()" />
        <main #content id="contenu-principal" tabindex="-1" class="shell-content">
          @if (breadcrumbs().length) { <app-breadcrumbs [items]="breadcrumbs()" /> }
          <router-outlet />
        </main>
      </div>
    </div>
    <ui-drawer #drawer title="Navigation" drawerSide="start" drawerWidth="min(20rem, calc(100vw - 3rem))"
      (opened)="drawerOpen.set(true)" (closed)="drawerOpen.set(false)">
      <app-sidebar />
    </ui-drawer>
    <ui-toasts />
  `,
  styleUrl: './dashboard-layout.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardLayout {
  protected readonly layout = inject(LayoutService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly drawer = viewChild.required(Modal);
  private readonly content = viewChild<ElementRef<HTMLElement>>('content');
  private readonly route = toSignal(
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), map(() => lastRoute(this.router.routerState.snapshot.root))),
    { initialValue: lastRoute(this.router.routerState.snapshot.root) },
  );

  protected readonly title = computed(() => this.route().title ?? 'Livraison');
  protected readonly breadcrumbs = computed(() => {
    const route = this.route();
    const section = route.data['section'] as NavigationId | undefined;
    const crumbs = breadcrumbsFor(this.title(), section);
    if (section !== 'orders' && section !== 'tracking' && section !== 'deliverers') return crumbs;
    const context = section === 'deliverers' ? delivererParams(parseDelivererQuery(route.queryParamMap))
      : listParams(parseOrdersQuery(route.queryParamMap, section === 'orders' && this.permissions.can('finance.read')));
    return crumbs.map(crumb => crumb.path === navigation[section].path ? { ...crumb, queryParams: context } : crumb);
  });
  protected readonly drawerOpen = signal(false);

  constructor() {
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd || event instanceof NavigationSkipped),
      takeUntilDestroyed(),
    ).subscribe(event => {
      if (this.drawerOpen()) this.drawer().close();
      if (event instanceof NavigationEnd) {
        const main = this.content()?.nativeElement;
        if (main) main.scrollTop = 0;
      }
    });

    effect(() => {
      if (!this.layout.mobile() && this.drawerOpen()) this.drawer().close();
    });
  }

  protected skipToContent(event: MouseEvent): void {
    event.preventDefault();
    this.content()?.nativeElement.focus();
  }
}
