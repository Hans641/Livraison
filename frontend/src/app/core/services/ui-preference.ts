type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function readPreference<T extends string>(
  getStorage: () => PreferenceStorage | undefined,
  key: string,
  options: readonly T[],
): T | undefined {
  try {
    const value = getStorage()?.getItem(key);
    return options.find(option => option === value);
  } catch {
    return undefined;
  }
}

export function savePreference(getStorage: () => PreferenceStorage | undefined, key: string, value: string): void {
  try {
    getStorage()?.setItem(key, value);
  } catch {
    // The in-memory preference still applies when browser storage is unavailable.
  }
}
