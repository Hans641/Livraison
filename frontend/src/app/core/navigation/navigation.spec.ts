import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { authorizedReturnUrl } from './workspace-routes';
import { breadcrumbsFor, navigationForRole } from './navigation';

describe('navigation autorisée', () => {
  it.each(['ADMIN', 'MANAGER'] as const)('rend accessibles les modules de gestion à %s', role => {
    const ids = navigationForRole(role).flatMap(group => group.items.map(item => item.id));
    expect(ids).toEqual(['overview', 'orders', 'tracking', 'deliverers', 'clients', 'incidents', 'statistics']);
  });

  it('limite OPERATOR aux modules opérationnels de la navigation', () => {
    const ids = navigationForRole('OPERATOR').flatMap(group => group.items.map(item => item.id));
    expect(ids).toEqual(['overview', 'orders', 'tracking', 'deliverers', 'clients', 'incidents']);
  });

  it('autorise la fiche mais réserve l’édition des livreurs à la gestion', () => {
    expect(authorizedReturnUrl('/livreurs/42', 'OPERATOR')).toBe('/livreurs/42');
    expect(authorizedReturnUrl('/livreurs/42/modifier', 'OPERATOR')).toBe('/dashboard');
    expect(authorizedReturnUrl('/livreurs/42/modifier', 'MANAGER')).toBe('/livreurs/42/modifier');
  });

  it('limite USER à la vue d’ensemble tant que la propriété des ressources est inconnue', () => {
    expect(navigationForRole('USER').flatMap(group => group.items.map(item => item.id))).toEqual(['overview']);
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
