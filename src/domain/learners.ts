/**
 * Recherche inversée : quels Pokémon apprennent une attaque ou peuvent avoir un talent.
 * Table embarquée (public/data/learners.json), listes de numéros triés et codés en écarts
 * (`[25, 26, 172]` → `[25, 1, 146]`) : le fichier compressé reste petit.
 */

export interface LearnersFile {
  /** Attaque → numéros (écarts). */
  moves: Record<string, number[]>;
  /** Talent → numéros (écarts) ; `hidden` : ceux pour qui c'est le talent caché. */
  abilities: Record<string, { all: number[]; hidden?: number[] }>;
}

export function encodeIds(ids: Iterable<number>): number[] {
  const sorted = [...new Set(ids)].sort((a, b) => a - b);
  return sorted.map((id, i) => (i === 0 ? id : id - sorted[i - 1]!));
}

export function decodeIds(deltas: readonly number[]): number[] {
  let acc = 0;
  return deltas.map((d) => (acc += d));
}

export interface ReverseQuery {
  move: string | null;
  ability: string | null;
}

/**
 * Numéros des Pokémon qui répondent à toutes les conditions demandées, ou null si aucune
 * condition (pas de restriction). Attaque ou talent inconnu : ensemble vide.
 */
export function allowedIds(file: LearnersFile, q: ReverseQuery): Set<number> | null {
  let out: Set<number> | null = null;
  const restrict = (ids: number[]) => {
    out = out ? new Set(ids.filter((id) => out!.has(id))) : new Set(ids);
  };
  if (q.move) restrict(decodeIds(file.moves[q.move] ?? []));
  if (q.ability) restrict(decodeIds(file.abilities[q.ability]?.all ?? []));
  return out;
}

/** Pokémon pour qui ce talent est le talent caché. */
export function hiddenAbilityIds(file: LearnersFile, ability: string): Set<number> {
  return new Set(decodeIds(file.abilities[ability]?.hidden ?? []));
}

/** Numéro d'un Pokémon depuis son URL PokeAPI (`…/pokemon/10100/`). */
export function idFromUrl(url: string): number | null {
  const m = /\/pokemon\/(\d+)\/?$/.exec(url);
  return m ? Number(m[1]) : null;
}
