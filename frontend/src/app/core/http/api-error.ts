import type { SpringApiError } from '../models/api.models';

const messages: Partial<Record<number, string>> = {
  0: 'Connexion au serveur indisponible.',
  400: 'La requête est invalide.',
  401: 'Une connexion est nécessaire.',
  403: 'Vous n’avez pas accès à cette action.',
  404: 'La ressource est introuvable.',
  409: 'Cette action entre en conflit avec les données actuelles.',
  422: 'Cette action ne respecte pas les règles métier.',
  429: 'Trop de requêtes. Réessayez dans quelques instants.',
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details: readonly string[] = [],
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function normalizeApiError(status: number, body: unknown): ApiError {
  // HttpClient peut lever une erreur de décodage même après un HTTP 2xx.
  if (status >= 200 && status < 300) {
    return new ApiError(502, 'Le serveur a renvoyé une réponse illisible.');
  }
  if (status >= 500) {
    return new ApiError(status, 'Le serveur n’a pas pu traiter la requête.');
  }

  const payload = typeof body === 'object' && body !== null
    ? body as Partial<Record<keyof SpringApiError | "code", unknown>>
    : undefined;
  const message = payload?.message;
  const details = payload?.details;
  return new ApiError(
    status,
    typeof message === 'string' && message.trim() ? message : messages[status] ?? 'La requête a échoué.',
    Array.isArray(details) ? details.filter((detail): detail is string => typeof detail === 'string') : [],
    typeof payload?.code === 'string' ? payload.code : undefined,
  );
}
