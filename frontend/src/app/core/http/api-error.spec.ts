import { describe, expect, it } from 'vitest';
import { normalizeApiError } from './api-error';

describe('normalizeApiError', () => {
  it('conserve le statut, le message métier et les détails textuels', () => {
    const error = normalizeApiError(422, { message: 'Commande déjà livrée', details: ['statut', 12] });
    expect(error.status).toBe(422);
    expect(error.message).toBe('Commande déjà livrée');
    expect(error.details).toEqual(['statut']);
  });

  it('applique un message de repli à une réponse HTML ou vide', () => {
    expect(normalizeApiError(401, '<html>').message).toBe('Une connexion est nécessaire.');
    expect(normalizeApiError(0, null).message).toBe('Connexion au serveur indisponible.');
    const serverError = normalizeApiError(500, { message: 'diagnostic interne' });
    expect(serverError.status).toBe(500);
    expect(serverError.message).toBe('Le serveur n’a pas pu traiter la requête.');
  });
});
