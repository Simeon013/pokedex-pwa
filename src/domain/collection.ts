/**
 * Progression de la collection : par espèce (formes par défaut uniquement), au total et par génération.
 */
import type { CollectionSets } from './filters';
import { GENERATIONS } from './generations';
import type { IndexEntry } from './models';

export interface Progress {
  total: number;
  seen: number;
  caught: number;
  shinyFound: number;
  favorites: number;
}

export interface GenerationProgress extends Progress {
  generation: number;
  region: string;
}

function count(entries: readonly IndexEntry[], sets: CollectionSets): Progress {
  const p: Progress = { total: entries.length, seen: 0, caught: 0, shinyFound: 0, favorites: 0 };
  for (const e of entries) {
    if (sets.seen.has(e.id)) p.seen++;
    if (sets.caught.has(e.id)) p.caught++;
    if (sets.shinyFound.has(e.id)) p.shinyFound++;
    if (sets.favorites.has(e.id)) p.favorites++;
  }
  return p;
}

export function collectionProgress(species: readonly IndexEntry[], sets: CollectionSets): { overall: Progress; byGeneration: GenerationProgress[] } {
  return {
    overall: count(species, sets),
    byGeneration: GENERATIONS.map((g) => ({
      generation: g.id,
      region: g.region,
      ...count(
        species.filter((e) => e.speciesId >= g.range[0] && e.speciesId <= g.range[1]),
        sets,
      ),
    })),
  };
}

/** Ratio borné à [0, 1] (0 si total nul). */
export const ratio = (value: number, total: number) => (total > 0 ? Math.min(1, Math.max(0, value / total)) : 0);
