import '@angular/compiler';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pageItems } from './pagination/pagination';
import { ToastService } from './overlays/toast';
import { delivererBadges, orderBadges } from './status-badge/status-badge';

const tokens = readFileSync(new URL('../../../../styles/tokens.css', import.meta.url), 'utf8');

function luminance(name: string): number {
  const hex = tokens.match(new RegExp('--color-' + name + ': #([\\da-f]{6});', 'i'))?.[1];
  if (!hex) throw new Error('Couleur absente : ' + name);
  const linear = [0, 2, 4].map(index => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
}

function contrast(foreground: string, background: string) {
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe('contrastes des jetons', () => {
  it.each([
    ['on-primary', 'primary'], ['on-primary', 'primary-hover'], ['on-primary', 'primary-active'],
    ['text-muted', 'surface'], ['text-muted', 'background'], ['text-secondary', 'muted'],
    ['success', 'success-bg'], ['danger', 'danger-bg'], ['warning', 'warning-bg'],
    ['info', 'info-bg'], ['primary-ink', 'primary-light'],
  ])('%s sur %s atteint 4,5:1', (foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  it('la bordure des champs et le focus se distinguent sur la surface', () => {
    expect(contrast('control-border', 'surface')).toBeGreaterThanOrEqual(3);
    expect(contrast('focus', 'surface')).toBeGreaterThanOrEqual(3);
  });
});

describe('pagination', () => {
  it('renvoie des index à base zéro pour les petits ensembles', () => {
    expect(pageItems(0, 0)).toEqual([]);
    expect(pageItems(3, 0)).toEqual([0, 1, 2]);
  });

  it('conserve la page courante et les extrémités des grands ensembles', () => {
    expect(pageItems(12, 0)).toEqual([0, 1, 2, 3, 4, 'gap-end', 11]);
    expect(pageItems(12, 6)).toEqual([0, 'gap-start', 5, 6, 7, 'gap-end', 11]);
    expect(pageItems(12, 11)).toEqual([0, 'gap-start', 7, 8, 9, 10, 11]);
  });
});

describe('badges et notifications', () => {
  it('utilise les variantes métier sans masquer le libellé', () => {
    expect(orderBadges.RETOURNEE).toEqual({ label: 'Retournée', tone: 'primary' });
    expect(delivererBadges.INDISPONIBLE.tone).toBe('neutral');
  });

  it('ferme uniquement la notification demandée', () => {
    const toast = new ToastService();
    const first = toast.show({ title: 'Premier message', tone: 'info' });
    const second = toast.show({ title: 'Deuxième message', tone: 'success' });
    toast.dismiss(first);
    expect(toast.messages().map(item => item.id)).toEqual([second]);
  });
});
