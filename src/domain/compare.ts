/**
 * Comparateur : sélection (au plus 4 Pokémon, via `?ids=` dans l'URL), radar des stats, meilleures valeurs.
 */
import { STAT_KEYS, type BaseStats } from './models';

export const MAX_COMPARED = 4;

/** Lit `"6,25,abc,6"` → `[6, 25]` (entiers positifs, sans doublon, au plus MAX_COMPARED). */
export function parseCompareIds(param: string | null): number[] {
  if (!param) return [];
  const ids: number[] = [];
  for (const part of param.split(',')) {
    const n = Number(part.trim());
    if (Number.isInteger(n) && n > 0 && !ids.includes(n)) ids.push(n);
    if (ids.length === MAX_COMPARED) break;
  }
  return ids;
}

/** Sommets du polygone radar : axe i à l'angle -90° + i·60°, rayon proportionnel à la stat. */
export function radarPoints(stats: BaseStats, radius: number, max: number, cx = 0, cy = 0): Array<[number, number]> {
  return STAT_KEYS.map((_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / STAT_KEYS.length;
    const r = (Math.min(stats[i] ?? 0, max) / max) * radius;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  });
}

/** Pour chaque stat (et le total, en dernier), la valeur maximale parmi les Pokémon comparés. */
export function bestValues(all: readonly BaseStats[]): number[] {
  const best = STAT_KEYS.map((_, i) => Math.max(0, ...all.map((s) => s[i] ?? 0)));
  best.push(Math.max(0, ...all.map((s) => s.reduce((a, b) => a + b, 0))));
  return best;
}

/** Échelle du radar : arrondie au-dessus de la plus haute stat (au moins 150 pour garder des formes lisibles). */
export function radarScale(all: readonly BaseStats[]): number {
  const top = Math.max(0, ...all.flatMap((s) => s));
  return Math.max(150, Math.ceil(top / 50) * 50);
}
