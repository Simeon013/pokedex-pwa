import { describe, expect, it } from 'vitest';
import { DEXES, dexFormRegion, dexNumbers } from './regionalDex';
import dexes from '../../public/data/dexes.json';

describe('Pokédex régionaux', () => {
  it('numéros à partir du premier (Victini n° 000 dans Unys)', () => {
    expect(dexNumbers({ start: 0, ids: [494, 495] }).get(494)).toBe(0);
    expect(dexNumbers({ start: 1, ids: [906, 907] }).get(907)).toBe(2);
  });
  it('données embarquées : chaque Pokédex est présent et cohérent', () => {
    for (const d of DEXES) expect((dexes as Record<string, { ids: number[] }>)[d.slug]?.ids.length).toBeGreaterThan(100);
    expect(dexes.kanto.ids).toHaveLength(151);
    expect(dexes.paldea.ids[0]).toBe(906);
    expect(dexFormRegion('updated-alola')).toBe('alola');
  });
});
