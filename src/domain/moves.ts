/**
 * Attaques : table embarquée (`public/data/moves.json`, générée par `npm run build:index`)
 * et attaques apprises par un Pokémon, par jeu et par méthode.
 */
import type { Lang, LocalizedNames, TypeName } from './models';

export type DamageClass = 'physical' | 'special' | 'status';

/** Une attaque, valeurs actuelles (les changements d'une génération à l'autre ne sont pas gardés). */
export interface MoveInfo {
  type: TypeName;
  damageClass: DamageClass;
  power: number | null;
  accuracy: number | null;
  pp: number | null;
  priority: number;
  names: LocalizedNames;
  /** Description courte par langue (dernière entrée de jeu, sinon effet résumé). */
  descriptions: Partial<Record<Lang, string>>;
}

/** Groupe de versions (ex. « Écarlate et Violet »), dans l'ordre de sortie. */
export interface VersionGroupInfo {
  slug: string;
  order: number;
  generation: number;
  /** Noms construits à partir des versions (« Écarlate / Violet ») ; PokeAPI n'en fournit pas. */
  names?: LocalizedNames;
}

/** Combine les noms des versions d'un groupe : « Épée / Bouclier », « Écarlate / Violet – Le Masque Turquoise ». */
export function versionGroupName(versionNames: readonly string[]): string {
  if (versionNames.length < 2) return versionNames[0] ?? '';
  const parts = versionNames.map((n) => {
    const i = n.indexOf(':');
    return i > 0 ? { head: n.slice(0, i).trim(), tail: n.slice(i + 1).trim() } : { head: n.trim(), tail: '' };
  });
  const tail = parts[0]?.tail ?? '';
  const heads = parts.map((p) => p.head).filter((h, i, all) => all.indexOf(h) === i).join(' / ');
  return tail && parts.every((p) => p.tail === tail) ? `${heads} – ${tail}` : versionNames.join(' / ');
}

/** Rééditions japonaises de la 1re génération : mêmes attaques que Rouge / Bleu, masquées. */
const HIDDEN_VERSION_GROUPS = new Set(['red-green-japan', 'blue-japan']);

/** Jeu affiché par défaut : le plus récent où le Pokémon apprend des attaques par niveau. */
export function defaultVersionGroup(learnset: Learnset, groups: readonly VersionGroupInfo[]): string | undefined {
  return (groups.find((g) => learnset[g.slug]?.some(([, method]) => method === 'level-up')) ?? groups[0])?.slug;
}

export interface MovesTable {
  versionGroups: VersionGroupInfo[];
  /** Par slug d'attaque. */
  moves: Record<string, MoveInfo>;
}

/** Attaque apprise dans un jeu : [slug, méthode, niveau (0 si sans objet)]. */
export type LearnedMove = [move: string, method: string, level: number];

/** Attaques apprises par groupe de versions. */
export type Learnset = Record<string, LearnedMove[]>;

/** Méthodes affichées comme onglets ; les méthodes rares sont regroupées dans « other ». */
export const METHOD_GROUPS = ['level-up', 'machine', 'egg', 'tutor', 'other'] as const;
export type MethodGroup = (typeof METHOD_GROUPS)[number];

export function methodGroup(method: string): MethodGroup {
  return (METHOD_GROUPS as readonly string[]).includes(method) ? (method as MethodGroup) : 'other';
}

interface RawPokemonMove {
  move: { name: string };
  version_group_details: Array<{
    level_learned_at: number;
    version_group: { name: string };
    move_learn_method: { name: string };
  }>;
}

/** Réponse /pokemon/{id} → attaques par jeu, en ne gardant que l'essentiel. */
export function toLearnset(moves: readonly RawPokemonMove[] | undefined): Learnset {
  const out: Learnset = {};
  for (const m of moves ?? []) {
    for (const d of m.version_group_details) {
      const list = (out[d.version_group.name] ??= []);
      if (!list.some(([s, meth, lvl]) => s === m.move.name && meth === d.move_learn_method.name && lvl === d.level_learned_at)) {
        list.push([m.move.name, d.move_learn_method.name, d.level_learned_at]);
      }
    }
  }
  return out;
}

/** Jeux où le Pokémon apprend des attaques, du plus récent au plus ancien. */
export function versionGroupsOf(learnset: Learnset, all: readonly VersionGroupInfo[]): VersionGroupInfo[] {
  const order = new Map(all.map((v, i) => [v.slug, v.order ?? i]));
  return Object.keys(learnset)
    .filter((slug) => (learnset[slug]?.length ?? 0) > 0 && !HIDDEN_VERSION_GROUPS.has(slug))
    .map((slug) => all.find((v) => v.slug === slug) ?? { slug, order: Number.MAX_SAFE_INTEGER, generation: 0 })
    .sort((a, b) => (order.get(b.slug) ?? b.order) - (order.get(a.slug) ?? a.order));
}

export interface MoveRow {
  slug: string;
  method: string;
  level: number;
  info: MoveInfo | undefined;
}

/**
 * Lignes d'un onglet. Une attaque apprise à plusieurs niveaux apparaît une fois par niveau
 * (comme dans les jeux) ; dans les autres onglets, une seule fois.
 */
export function rowsFor(list: readonly LearnedMove[], group: MethodGroup, table: MovesTable | null): MoveRow[] {
  const seen = new Set<string>();
  const rows: MoveRow[] = [];
  for (const [slug, method, level] of list) {
    if (methodGroup(method) !== group) continue;
    const key = group === 'level-up' ? `${slug}|${level}` : slug;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ slug, method, level, info: table?.moves[slug] });
  }
  return rows;
}

export type MoveSortKey = 'level' | 'name' | 'type' | 'class' | 'power' | 'accuracy' | 'pp';

const CLASS_ORDER: Record<DamageClass, number> = { physical: 0, special: 1, status: 2 };

/**
 * Tri des lignes. Valeurs absentes (« — ») toujours en fin de liste, quel que soit le sens ;
 * à égalité, ordre alphabétique.
 */
export function sortRows(rows: readonly MoveRow[], key: MoveSortKey, dir: 'asc' | 'desc', lang: Lang): MoveRow[] {
  const name = (r: MoveRow) => r.info?.names[lang] ?? r.info?.names.en ?? r.slug;
  const value = (r: MoveRow): number | string | null => {
    switch (key) {
      case 'level':
        return r.level;
      case 'name':
        return name(r);
      case 'type':
        return r.info?.type ?? null;
      case 'class':
        return r.info ? CLASS_ORDER[r.info.damageClass] : null;
      case 'power':
        return r.info?.power ?? null;
      case 'accuracy':
        return r.info?.accuracy ?? null;
      case 'pp':
        return r.info?.pp ?? null;
    }
  };
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === null && vb !== null) return 1;
    if (vb === null && va !== null) return -1;
    let c = 0;
    if (va !== null && vb !== null) c = typeof va === 'string' ? va.localeCompare(vb as string, lang) : va - (vb as number);
    return c * sign || name(a).localeCompare(name(b), lang);
  });
}

/** Bonus de même type (STAB, ×1,5) : attaque offensive du type du Pokémon. */
export function isStab(info: MoveInfo | undefined, types: readonly TypeName[]): boolean {
  return !!info && info.damageClass !== 'status' && types.includes(info.type);
}
