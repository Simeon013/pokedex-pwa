/**
 * Équipe (6 Pokémon au plus, 4 attaques chacun) : analyse défensive et offensive des types,
 * alertes, et format de partage par lien.
 */
import { TYPE_NAMES, type TypeName } from './models';
import type { MoveInfo } from './moves';
import { defensiveMultiplier, effectiveness } from './typeChart';

export const TEAM_SIZE = 6;
export const MOVES_PER_MEMBER = 4;

export interface TeamMember {
  /** Identifiant /pokemon/{id}. */
  id: number;
  /** Slugs d'attaques, 4 au plus. */
  moves: string[];
}

export interface Team {
  id: string;
  name: string;
  members: TeamMember[];
}

/* ---------- Défense ---------- */

export interface DefenseRow {
  type: TypeName;
  /** Multiplicateur subi par chaque membre. */
  multipliers: number[];
  weak: number;
  resist: number;
  immune: number;
}

/** Pour chaque type attaquant : ce que subit chaque membre, et combien sont faibles / résistent. */
export function teamDefense(memberTypes: ReadonlyArray<readonly TypeName[]>): DefenseRow[] {
  return TYPE_NAMES.map((type) => {
    const multipliers = memberTypes.map((types) => defensiveMultiplier(type, types));
    return {
      type,
      multipliers,
      weak: multipliers.filter((x) => x > 1).length,
      resist: multipliers.filter((x) => x > 0 && x < 1).length,
      immune: multipliers.filter((x) => x === 0).length,
    };
  });
}

/* ---------- Attaque ---------- */

/**
 * Types offensifs d'un membre : ceux de ses attaques offensives choisies ; sans attaque
 * offensive choisie, ses propres types (il en aura presque toujours une de son type).
 */
export function attackTypes(memberTypes: readonly TypeName[], moves: readonly string[], table: Record<string, MoveInfo> | null): TypeName[] {
  const fromMoves = moves
    .map((m) => table?.[m])
    .filter((i): i is MoveInfo => !!i && i.damageClass !== 'status')
    .map((i) => i.type);
  return [...new Set(fromMoves.length ? fromMoves : memberTypes)];
}

export interface CoverageCell {
  /** Type défenseur (mono-type). */
  type: TypeName;
  /** Meilleur multiplicateur obtenu par l'équipe. */
  best: number;
  /** Membres (index) qui l'obtiennent. */
  by: number[];
}

/** Pour chaque type défenseur : le meilleur multiplicateur atteint par l'équipe. */
export function teamCoverage(memberAttackTypes: ReadonlyArray<readonly TypeName[]>): CoverageCell[] {
  return TYPE_NAMES.map((type) => {
    let best = memberAttackTypes.length ? 0 : 1;
    let by: number[] = [];
    memberAttackTypes.forEach((attacks, i) => {
      const m = Math.max(0, ...attacks.map((a) => effectiveness(a, type)));
      if (m > best) {
        best = m;
        by = [i];
      } else if (m === best && m > 0) by.push(i);
    });
    return { type, best, by };
  });
}

/* ---------- Alertes ---------- */

export type TeamWarning =
  | { kind: 'shared-weakness'; type: TypeName; count: number }
  | { kind: 'not-covered'; types: TypeName[] };

/**
 * - Faiblesse partagée : 3 membres ou plus faibles à un type (ou 2 dans une équipe de 4 ou moins)
 *   sans aucun membre qui y résiste.
 * - Types que l'équipe ne touche jamais en super efficace.
 */
export function teamWarnings(defense: readonly DefenseRow[], coverage: readonly CoverageCell[], size: number): TeamWarning[] {
  if (size === 0) return [];
  const out: TeamWarning[] = [];
  const threshold = size <= 4 ? 2 : 3;
  for (const row of defense) {
    if (row.weak >= threshold && row.resist + row.immune === 0) out.push({ kind: 'shared-weakness', type: row.type, count: row.weak });
  }
  out.sort((a, b) => (b.kind === 'shared-weakness' ? b.count : 0) - (a.kind === 'shared-weakness' ? a.count : 0));
  const notCovered = coverage.filter((c) => c.best < 2).map((c) => c.type);
  if (notCovered.length) out.push({ kind: 'not-covered', types: notCovered });
  return out;
}

/* ---------- Partage ---------- */

/** Équipe → paramètre d'URL : "25:thunderbolt.surf,6:flamethrower". */
export function encodeTeam(members: readonly TeamMember[]): string {
  return members.map((m) => [m.id, m.moves.join('.')].filter(Boolean).join(':')).join(',');
}

/** Paramètre d'URL → membres (entrées invalides ignorées, 6 au plus, 4 attaques chacun). */
export function decodeTeam(param: string | null): TeamMember[] {
  if (!param) return [];
  const out: TeamMember[] = [];
  for (const part of param.split(',')) {
    const [rawId = '', rawMoves = ''] = part.split(':');
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) continue;
    const moves = rawMoves
      .split('.')
      .filter((m) => /^[a-z0-9-]{1,40}$/.test(m))
      .filter((m, i, all) => all.indexOf(m) === i)
      .slice(0, MOVES_PER_MEMBER);
    out.push({ id, moves });
    if (out.length === TEAM_SIZE) break;
  }
  return out;
}
