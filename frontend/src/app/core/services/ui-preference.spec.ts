import { describe, expect, it } from 'vitest';
import { readPreference, savePreference } from './ui-preference';

describe('stockage des préférences visuelles', () => {
  const key = 'livraison.ui.sidebar';
  const options = ['expanded', 'collapsed'] as const;

  it('relit une préférence sauvegardée', () => {
    const values = new Map<string, string>();
    const storage = () => ({
      getItem: (name: string) => values.get(name) ?? null,
      setItem: (name: string, value: string) => { values.set(name, value); },
    });
    savePreference(storage, key, 'collapsed');
    expect(readPreference(storage, key, options)).toBe('collapsed');
  });

  it('ignore les valeurs inconnues et les refus du navigateur', () => {
    const denied = () => { throw new Error('Stockage indisponible'); };
    expect(readPreference(denied, key, options)).toBeUndefined();
    expect(() => savePreference(denied, key, 'expanded')).not.toThrow();
    expect(readPreference(() => ({ getItem: () => 'autre', setItem: () => {} }), key, options)).toBeUndefined();
  });
});
