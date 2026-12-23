import { describe, expect, it } from 'vitest';
import { collectionProgress, ratio } from './collection';
import { bestValues, parseCompareIds, radarPoints, radarScale } from './compare';
import type { BaseStats, IndexEntry } from './models';

const entry = (id: number): IndexEntry =>
  ({ id, speciesId: id, slug: `p${id}`, names: { en: `p${id}` }, types: ['normal'], stats: [1, 1, 1, 1, 1, 1], generation: 1, rarity: 'normal', isDefault: true, formKind: 'default' }) as unknown as IndexEntry;

describe('collectionProgress', () => {
  it('compte par génération et au total', () => {
    const species = [1, 2, 151, 152, 1025].map(entry);
    const sets = { favorites: new Set([1]), seen: new Set([1, 2, 152]), caught: new Set([2, 10050]), shinyFound: new Set<number>() };
    const { overall, byGeneration } = collectionProgress(species, sets);
    expect(overall).toEqual({ total: 5, seen: 3, caught: 1, shinyFound: 0, favorites: 1 });
    expect(byGeneration[0]).toMatchObject({ generation: 1, region: 'kanto', total: 3, seen: 2 });
    expect(byGeneration[1]).toMatchObject({ total: 1, seen: 1 });
    expect(byGeneration[8]).toMatchObject({ region: 'paldea', total: 1, seen: 0 });
  });
  it('ratio borné', () => {
    expect(ratio(3, 0)).toBe(0);
    expect(ratio(5, 4)).toBe(1);
    expect(ratio(1, 4)).toBe(0.25);
  });
});

describe('comparateur', () => {
  it('lit les identifiants de l’URL', () => {
    expect(parseCompareIds('6, 25,abc,6,-3,1.5')).toEqual([6, 25]);
    expect(parseCompareIds('1,2,3,4,5')).toEqual([1, 2, 3, 4]);
    expect(parseCompareIds(null)).toEqual([]);
  });
  it('place les sommets du radar', () => {
    const pts = radarPoints([100, 100, 100, 100, 100, 100], 50, 100);
    expect(pts[0]![0]).toBeCloseTo(0);
    expect(pts[0]![1]).toBeCloseTo(-50);
    expect(pts[3]![1]).toBeCloseTo(50);
    expect(radarPoints([0, 0, 0, 0, 0, 300], 10, 100)[5]![0]).toBeCloseTo(-8.66, 1);
  });
  it('meilleures valeurs et échelle', () => {
    const a: BaseStats = [78, 84, 78, 109, 85, 100];
    const b: BaseStats = [35, 55, 40, 50, 50, 90];
    expect(bestValues([a, b])).toEqual([78, 84, 78, 109, 85, 100, 534]);
    expect(radarScale([a, b])).toBe(150);
    expect(radarScale([[255, 10, 10, 10, 10, 10]])).toBe(300);
  });
});
