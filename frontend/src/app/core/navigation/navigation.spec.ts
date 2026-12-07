import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { breadcrumbsFor, navigationForRole } from './navigation';

describe('navigation autorisée', () => {
  it.each(['ADMIN', 'MANAGER'] as const)('rend accessibles les modules de gestion à %s', role => {
    const ids = navigationForRole(role).flatMap(group => group.items.map(item => item.id));
    expect(ids).toEqual(['overview', 'orders', 'tracking', 'deliverers', 'clients', 'incidents', 'statistics']);
  });

  it.each(['OPERATOR', 'USER'] as const)('limite les entrées visibles pour %s', role => {
    const ids = navigationForRole(role).flatMap(group => group.items.map(item => item.id));
    expect(ids).toEqual(['overview', 'orders', 'tracking', 'clients', 'incidents']);
  });

  it('masque les modules tant que le rôle est indisponible', () => {
    expect(navigationForRole(undefined)).toEqual([]);
  });
});

describe('fil d’Ariane', () => {
  it('affiche des liens vers la racine et le module parent pour une sous-route', () => {
    expect(breadcrumbsFor('Nouvelle commande', 'orders')).toEqual([
      { label: 'Accueil', path: '/dashboard' },
      { label: 'Commandes', path: '/commandes' },
      { label: 'Nouvelle commande' },
    ]);
  });

  it('n’ajoute pas le module deux fois sur une route principale', () => {
    expect(breadcrumbsFor('Livreurs', 'deliverers')).toEqual([
      { label: 'Accueil', path: '/dashboard' },
      { label: 'Livreurs' },
    ]);
    expect(breadcrumbsFor('Vue d’ensemble', 'overview')).toEqual([]);
  });
});
