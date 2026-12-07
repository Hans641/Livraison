import type { IncidentType } from '../../core/models/api.models';

export const incidentLabels: Record<IncidentType, string> = {
  CLIENT_ABSENT: 'Client absent',
  ADRESSE_INCORRECTE: 'Adresse incorrecte',
  COLIS_ENDOMMAGE: 'Colis endommagé',
  VEHICULE_EN_PANNE: 'Véhicule en panne',
  REFUS_CLIENT: 'Refus du client',
};
export const incidentTypes = Object.keys(incidentLabels) as IncidentType[];

export function incidentStatus(resolution?: string | null) {
  return resolution?.trim() ? { label: 'Résolu', tone: 'success' } as const
    : { label: 'Ouvert', tone: 'warning' } as const;
}

export function validId(raw: string | null): number | undefined {
  if (!raw || !/^[1-9]\d*$/.test(raw)) return undefined;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : undefined;
}
