import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { distinctUntilChanged, map, of, startWith, Subject, switchMap, timer } from 'rxjs';
import type { Client, Page } from '../../../core/models/api.models';
import { ClientsApi } from '../../../core/services/clients.api';
import { Button } from '../../../shared/components/ui/button/button';
import { FormField, NativeControl, SearchInput } from '../../../shared/components/ui/forms/form-field';
import { loadOrderData } from '../order-loading';

@Component({
  selector: 'app-client-selector',
  imports: [ReactiveFormsModule, Button, FormField, NativeControl, SearchInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    .results { display: grid; gap: var(--space-2); padding: var(--space-2) 0; }
    .results button { justify-content: flex-start; text-align: start; width: 100%; height: auto; white-space: normal; overflow-wrap: anywhere; }
  `],
  template: `
    @if (selected(); as client) {
      <div class="ui-cluster">
        <strong>{{ client.nom }}</strong>
        <button uiButton variant="outline" size="small" data-change-client [disabled]="disabled()" (click)="clear()">Changer de client</button>
      </div>
      @if (client.adresseParDefaut) { <p class="ui-caption">{{ client.adresseParDefaut }}</p> }
    } @else {
      <ui-form-field controlId="order-clientId" label="Rechercher un client" [error]="error()"
        description="Saisissez un nom, un numéro de téléphone ou une adresse électronique, puis sélectionnez un résultat.">
        <ui-search><input type="search" uiSearchInput [formControl]="search" /></ui-search>
      </ui-form-field>
      @if (state(); as result) {
        @if (result.loading) {
          <p class="ui-caption" role="status">Recherche des clients…</p>
        } @else if (result.error) {
          <p class="ui-field-error" role="alert">{{ result.error.message }}</p>
          <button uiButton variant="outline" size="small" (click)="changePage(requestedPage)">Réessayer</button>
        } @else if (result.data; as page) {
          <div class="results" role="group" aria-label="Clients trouvés">
            @for (client of page.content; track client.id) {
              <button uiButton variant="outline" [disabled]="disabled()" (click)="select(client)">
                <span>{{ client.nom }} <span class="ui-caption">· {{ client.telephone }}</span></span>
              </button>
            } @empty { <p class="ui-caption" role="status">Aucun client trouvé.</p> }
          </div>
          @if (page.totalPages > 1) {
            <div class="ui-cluster">
              <button uiButton variant="outline" size="small" [disabled]="page.first" (click)="changePage(page.number - 1)">Clients précédents</button>
              <span class="ui-caption">Page {{ page.number + 1 }} sur {{ page.totalPages }}</span>
              <button uiButton variant="outline" size="small" [disabled]="page.last" (click)="changePage(page.number + 1)">Clients suivants</button>
            </div>
          }
        }
      }
    }
  `,
})
export class ClientSelector {
  private readonly api = inject(ClientsApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly selected = input<Client | null>(null);
  readonly disabled = input(false);
  readonly error = input<string>();
  readonly selectedChange = output<Client | null>();

  protected readonly search = new FormControl('', { nonNullable: true });
  private readonly pages = new Subject<number>();
  protected requestedPage = 0;
  protected readonly state = toSignal(toObservable(this.selected).pipe(
    switchMap(selected => selected ? of(undefined) : this.search.valueChanges.pipe(
      startWith(this.search.value),
      map(query => query.trim()),
      distinctUntilChanged(),
      switchMap(recherche => !recherche ? of(undefined) : timer(350).pipe(
        switchMap(() => this.pages.pipe(
          startWith(0),
          switchMap(page => {
            this.requestedPage = page;
            return loadOrderData<Page<Client>>(this.api.search({ recherche }, {
              page, size: 5, sort: ['nom,asc', 'id,asc'],
            }));
          }),
        )),
        startWith({ loading: true, data: undefined, error: undefined }),
      )),
    )),
  ));

  protected changePage(page: number): void {
    this.pages.next(page);
  }

  protected select(client: Client): void {
    this.selectedChange.emit(client);
    this.focus('[data-change-client]');
  }

  protected clear(): void {
    this.search.setValue('');
    this.selectedChange.emit(null);
    this.focus('input[type=search]');
  }

  private focus(selector: string): void {
    const element = this.host.nativeElement;
    element.ownerDocument.defaultView?.requestAnimationFrame(() => {
      element.querySelector<HTMLElement>(selector)?.focus();
    });
  }
}
