/**
 * Talents et objets tenus pour le Team builder : table embarquée (noms, descriptions) et
 * effets pris en compte dans l'analyse des types.
 */
import type { Lang, TypeName } from './models';

export interface AbilityData {
  names: Partial<Record<Lang, string>> & { en: string };
  descriptions: Partial<Record<Lang, string>>;
}

export interface ItemData extends AbilityData {
  category: string;
}

export interface AbilitiesItemsTable {
  abilities: Record<string, AbilityData>;
  items: Record<string, ItemData>;
  /** Catégories d'objets, dans l'ordre d'affichage. */
  itemCategories: Array<{ slug: string; names: Partial<Record<Lang, string>> & { en: string } }>;
}

/** Catégories d'objets proposées (objets utiles en combat, tenus par un Pokémon). */
export const ITEM_CATEGORIES = [
  'held-items',
  'choice',
  'type-enhancement',
  'plates',
  'type-protection',
  'in-a-pinch',
  'picky-healing',
  'medicine',
  'bad-held-items',
  'species-specific',
] as const;

export const itemSpriteUrl = (slug: string) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${slug}.png`;

/* ---------- Effets en défense ---------- */

export interface DefenseEffect {
  /** Types sans effet sur le porteur. */
  immune?: TypeName[];
  /** Multiplicateurs supplémentaires par type d'attaque. */
  factors?: Partial<Record<TypeName, number>>;
  /** Multiplicateur appliqué aux attaques super efficaces (Filtre, Solide Roc…). */
  superEffective?: number;
  /** Garde Mystik : seules les attaques super efficaces touchent. */
  wonderGuard?: boolean;
  /** Baie anti-type : divise par 2 une attaque super efficace de ce type (Normal : toujours). */
  berry?: TypeName;
}

export const ABILITY_DEFENSE: Record<string, DefenseEffect> = {
  levitate: { immune: ['ground'] },
  'earth-eater': { immune: ['ground'] },
  'flash-fire': { immune: ['fire'] },
  'well-baked-body': { immune: ['fire'] },
  'water-absorb': { immune: ['water'] },
  'storm-drain': { immune: ['water'] },
  'dry-skin': { immune: ['water'], factors: { fire: 1.25 } },
  'volt-absorb': { immune: ['electric'] },
  'lightning-rod': { immune: ['electric'] },
  'motor-drive': { immune: ['electric'] },
  'sap-sipper': { immune: ['grass'] },
  'thick-fat': { factors: { fire: 0.5, ice: 0.5 } },
  heatproof: { factors: { fire: 0.5 } },
  'water-bubble': { factors: { fire: 0.5 } },
  'purifying-salt': { factors: { ghost: 0.5 } },
  fluffy: { factors: { fire: 2 } },
  filter: { superEffective: 0.75 },
  'solid-rock': { superEffective: 0.75 },
  'prism-armor': { superEffective: 0.75 },
  'wonder-guard': { wonderGuard: true },
};

const BERRIES: Record<string, TypeName> = {
  'occa-berry': 'fire',
  'passho-berry': 'water',
  'wacan-berry': 'electric',
  'rindo-berry': 'grass',
  'yache-berry': 'ice',
  'chople-berry': 'fighting',
  'kebia-berry': 'poison',
  'shuca-berry': 'ground',
  'coba-berry': 'flying',
  'payapa-berry': 'psychic',
  'tanga-berry': 'bug',
  'charti-berry': 'rock',
  'kasib-berry': 'ghost',
  'haban-berry': 'dragon',
  'colbur-berry': 'dark',
  'babiri-berry': 'steel',
  'roseli-berry': 'fairy',
  'chilan-berry': 'normal',
};

export const ITEM_DEFENSE: Record<string, DefenseEffect> = {
  'air-balloon': { immune: ['ground'] },
  ...Object.fromEntries(Object.entries(BERRIES).map(([slug, type]) => [slug, { berry: type }])),
};

/** Talent ou objet qui a changé le multiplicateur d'une case. */
export type EffectSource = 'ability' | 'item';

/** Multiplicateur subi après talent et objet, et ce qui l'a modifié. */
export function applyDefense(base: number, type: TypeName, ability?: string, item?: string): { value: number; source: EffectSource | null } {
  let value = base;
  let source: EffectSource | null = null;
  const steps: Array<[EffectSource, DefenseEffect | undefined]> = [
    ['ability', ability ? ABILITY_DEFENSE[ability] : undefined],
    ['item', item ? ITEM_DEFENSE[item] : undefined],
  ];
  for (const [from, e] of steps) {
    if (!e || value === 0) continue;
    const before = value;
    if (e.immune?.includes(type)) value = 0;
    else if (e.wonderGuard && value <= 1) value = 0;
    else {
      if (e.factors?.[type]) value *= e.factors[type]!;
      if (e.superEffective && value > 1) value *= e.superEffective;
      if (e.berry === type && (value > 1 || type === 'normal')) value *= 0.5;
    }
    if (value !== before) source = from;
  }
  return { value, source };
}

/* ---------- Effets en attaque ---------- */

/** Peau Féérique, Peau Céleste… : les attaques Normal changent de type. */
const ATE: Record<string, TypeName> = { pixilate: 'fairy', aerilate: 'flying', refrigerate: 'ice', galvanize: 'electric' };

/** Type réel d'une attaque lancée par un Pokémon doté de ce talent. */
export function moveTypeWith(type: TypeName, ability?: string): TypeName {
  if (ability === 'normalize') return 'normal';
  if (ability && ATE[ability] && type === 'normal') return ATE[ability]!;
  return type;
}

/** Multiplicateur offensif après talent : Querelleur (Normal/Combat touchent Spectre), Lentiteintée. */
export function applyOffense(value: number, attack: TypeName, defender: TypeName, ability?: string): number {
  if (value === 0 && defender === 'ghost' && (attack === 'normal' || attack === 'fighting') && (ability === 'scrappy' || ability === 'minds-eye')) return 1;
  if (ability === 'tinted-lens' && value > 0 && value < 1) return value * 2;
  return value;
}

/** Talents et objets dont l'effet est pris en compte dans l'analyse. */
export const hasAnalysisEffect = {
  ability: (slug: string) => slug in ABILITY_DEFENSE || slug in ATE || ['normalize', 'scrappy', 'minds-eye', 'tinted-lens'].includes(slug),
  item: (slug: string) => slug in ITEM_DEFENSE,
};
