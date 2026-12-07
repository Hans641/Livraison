import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { apiParams } from './api-params';

describe('apiParams', () => {
  it('conserve les tris répétés et la première page et omet les valeurs absentes', () => {
    const params = apiParams({ page: 0, sort: ['datePrevue,desc', 'id,asc'], zone: undefined });
    expect(params.get('page')).toBe('0');
    expect(params.getAll('sort')).toEqual(['datePrevue,desc', 'id,asc']);
    expect(params.has('zone')).toBe(false);
  });
});
