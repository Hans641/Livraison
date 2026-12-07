import { describe, expect, it } from 'vitest';
import { incidentStatus, incidentTypes, validId } from './incident-view';

describe('incident logistique', () => {
  it('dérive son traitement du seul texte de résolution', () => {
    expect(incidentStatus(null)).toEqual({ label: 'Ouvert', tone: 'warning' });
    expect(incidentStatus('   ').label).toBe('Ouvert');
    expect(incidentStatus('Colis remplacé').label).toBe('Résolu');
    expect(incidentTypes).toEqual(['CLIENT_ABSENT', 'ADRESSE_INCORRECTE', 'COLIS_ENDOMMAGE', 'VEHICULE_EN_PANNE', 'REFUS_CLIENT']);
  });

  it('valide les identifiants numériques des ressources associées', () => {
    expect(validId('42')).toBe(42);
    expect(validId('0')).toBeUndefined();
    expect(validId('inc-42')).toBeUndefined();
    expect(validId('9007199254740993')).toBeUndefined();
  });
});
