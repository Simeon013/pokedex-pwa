import { describe, expect, it } from 'vitest';
import type { IndexEntry } from './models';
import { applyFilters, DEFAULT_FILTERS, EMPTY_COLLECTION } from './filters';
import { allowedIds, decodeIds, encodeIds, hiddenAbilityIds, idFromUrl, type LearnersFile } from './learners';

const file: LearnersFile = {
  moves: { earthquake: encodeIds([50, 25, 26, 10100]), 'volt-tackle': encodeIds([25, 26, 172]) },
  abilities: { static: { all: encodeIds([25, 26, 145]), hidden: encodeIds([145]) } },
};

describe('recherche inversée', () => {
  it('codage en écarts réversible, doublons retirés', () => {
    expect(encodeIds([26, 25, 172, 25])).toEqual([25, 1, 146]);
    expect(decodeIds(encodeIds([10100, 3, 9]))).toEqual([3, 9, 10100]);
    expect(idFromUrl('https://pokeapi.co/api/v2/pokemon/10100/')).toBe(10100);
    expect(idFromUrl('https://pokeapi.co/api/v2/pokemon-species/25/')).toBeNull();
  });

  it('attaque et talent combinés (intersection), sans condition : pas de restriction', () => {
    expect(allowedIds(file, { move: null, ability: null })).toBeNull();
    expect([...allowedIds(file, { move: 'earthquake', ability: null })!].sort((a, b) => a - b)).toEqual([25, 26, 50, 10100]);
    expect([...allowedIds(file, { move: 'earthquake', ability: 'static' })!].sort()).toEqual([25, 26]);
    expect(allowedIds(file, { move: 'inconnue', ability: null })!.size).toBe(0);
    expect([...hiddenAbilityIds(file, 'static')]).toEqual([145]);
  });

  it('appliqué aux filtres de la liste', () => {
    const e = (id: number, isDefault = true) => ({ id, speciesId: id > 10000 ? 26 : id, slug: String(id), names: { en: String(id) }, types: ['normal'], stats: [1, 1, 1, 1, 1, 1], generation: 1, isDefault }) as unknown as IndexEntry;
    const entries = [e(25), e(26), e(50), e(145), e(10100, false)];
    const allowed = allowedIds(file, { move: 'earthquake', ability: null });
    expect(applyFilters(entries, DEFAULT_FILTERS, EMPTY_COLLECTION, 'fr', allowed).map((x) => x.id)).toEqual([25, 26, 50]);
    expect(applyFilters(entries, { ...DEFAULT_FILTERS, includeForms: true }, EMPTY_COLLECTION, 'fr', allowed).map((x) => x.id)).toEqual([25, 26, 10100, 50]);
  });
});
