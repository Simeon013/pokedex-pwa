/**
 * Calculateur de dégâts : formule des jeux (génération 9), arrondis compris.
 *
 *   base = ⌊⌊⌊2N/5 + 2⌋ × Puissance × A / D⌋ / 50⌋ + 2
 *   puis, dans l'ordre : météo, coup critique, tirage aléatoire (85 à 100 %), bonus de même
 *   type (STAB), efficacité du type, brûlure, puis les autres multiplicateurs (objets, talents,
 *   écrans) enchaînés sur une base 4096 comme dans les jeux.
 *
 * Fonctions pures : l'interface fournit les Pokémon, l'attaque et le terrain.
 */
import { applyOffense, moveTypeWith } from './abilitiesItems';
import type { DamageClass } from './moves';
import { computeHp, computeStat } from './stats';
import { defensiveMultiplier } from './typeChart';
import type { TypeName } from './models';

export type NatureEffect = 0.9 | 1 | 1.1;
export type Weather = 'none' | 'sun' | 'rain' | 'sand' | 'snow';

export interface SideInput {
  /** Statistiques de base, dans l'ordre STAT_KEYS. */
  base: readonly number[];
  types: readonly TypeName[];
  level: number;
  /** EV par statistique (même ordre). IV 31 partout. */
  evs: readonly number[];
  /** Effet de la nature sur chaque statistique (même ordre ; PV ignorés). */
  natures: readonly NatureEffect[];
  /** Niveaux de boost de −6 à +6 (même ordre ; PV ignorés). */
  stages: readonly number[];
  ability?: string;
  item?: string;
  burned?: boolean;
}

export interface MoveInput {
  slug: string;
  type: TypeName;
  damageClass: DamageClass;
  power: number;
}

export interface FieldInput {
  weather: Weather;
  /** Protection ou Mur Lumière (selon la catégorie de l'attaque) côté défenseur. */
  screen: boolean;
  critical: boolean;
}

export interface DamageResult {
  /** Les 16 valeurs possibles (tirage 85 à 100 %), croissantes. */
  rolls: number[];
  min: number;
  max: number;
  defenderHp: number;
  /** Efficacité finale (0, 0,25… 4) après talents et objets. */
  effectiveness: number;
  /** Type réel de l'attaque (Peau Féérique…). */
  moveType: TypeName;
  stab: boolean;
  /** Statistiques utilisées : attaque et défense après boosts et modificateurs. */
  attack: number;
  defense: number;
  /** Multiplicateurs appliqués, pour expliquer le résultat. */
  notes: string[];
}

/** Arrondi des jeux : la moitié est arrondie vers le bas. */
export function pokeRound(x: number): number {
  return x % 1 > 0.5 ? Math.ceil(x) : Math.floor(x);
}

/** Enchaîne des multiplicateurs sur une base 4096 (comme les jeux). */
export function chainMods(mods: readonly number[]): number {
  let m = 4096;
  for (const mod of mods) {
    if (mod !== 4096) m = Math.round((m * mod) / 4096);
  }
  return m;
}

const applyMod = (value: number, mod4096: number) => pokeRound((value * mod4096) / 4096);

/** Statistique après boost : +1 = ×1,5 ; −1 = ×2/3 ; … (±6 au plus). */
export function applyStage(stat: number, stage: number): number {
  const s = Math.max(-6, Math.min(6, stage));
  return s >= 0 ? Math.floor((stat * (2 + s)) / 2) : Math.floor((stat * 2) / (2 - s));
}

export function sideStats(side: SideInput): number[] {
  return side.base.map((b, i) =>
    i === 0 ? computeHp({ base: b, level: side.level, iv: 31, ev: side.evs[0] ?? 0 }) : computeStat({ base: b, level: side.level, iv: 31, ev: side.evs[i] ?? 0, nature: side.natures[i] ?? 1 }),
  );
}

/** Objets qui renforcent un type d'attaque de 20 % (objets classiques et plaques). */
export const TYPE_BOOST_ITEMS: Record<string, TypeName> = {
  'silk-scarf': 'normal', charcoal: 'fire', 'mystic-water': 'water', 'miracle-seed': 'grass', magnet: 'electric', 'never-melt-ice': 'ice',
  'black-belt': 'fighting', 'poison-barb': 'poison', 'soft-sand': 'ground', 'sharp-beak': 'flying', 'twisted-spoon': 'psychic', 'silver-powder': 'bug',
  'hard-stone': 'rock', 'spell-tag': 'ghost', 'dragon-fang': 'dragon', 'black-glasses': 'dark', 'metal-coat': 'steel', 'fairy-feather': 'fairy',
  'flame-plate': 'fire', 'splash-plate': 'water', 'meadow-plate': 'grass', 'zap-plate': 'electric', 'icicle-plate': 'ice', 'fist-plate': 'fighting',
  'toxic-plate': 'poison', 'earth-plate': 'ground', 'sky-plate': 'flying', 'mind-plate': 'psychic', 'insect-plate': 'bug', 'stone-plate': 'rock',
  'spooky-plate': 'ghost', 'draco-plate': 'dragon', 'dread-plate': 'dark', 'iron-plate': 'steel', 'pixie-plate': 'fairy',
};

const RESIST_BERRIES: Record<string, TypeName> = {
  'occa-berry': 'fire', 'passho-berry': 'water', 'wacan-berry': 'electric', 'rindo-berry': 'grass', 'yache-berry': 'ice', 'chople-berry': 'fighting',
  'kebia-berry': 'poison', 'shuca-berry': 'ground', 'coba-berry': 'flying', 'payapa-berry': 'psychic', 'tanga-berry': 'bug', 'charti-berry': 'rock',
  'kasib-berry': 'ghost', 'haban-berry': 'dragon', 'colbur-berry': 'dark', 'babiri-berry': 'steel', 'roseli-berry': 'fairy', 'chilan-berry': 'normal',
};

/** Immunités apportées par un talent ou un objet du défenseur. */
const IMMUNE: Record<string, TypeName> = {
  levitate: 'ground', 'earth-eater': 'ground', 'air-balloon': 'ground', 'flash-fire': 'fire', 'well-baked-body': 'fire', 'water-absorb': 'water',
  'storm-drain': 'water', 'dry-skin': 'water', 'volt-absorb': 'electric', 'lightning-rod': 'electric', 'motor-drive': 'electric', 'sap-sipper': 'grass',
};

/** Attaques à règle spéciale : défense physique visée, statistique utilisée. */
const PHYSICAL_DEFENSE = new Set(['psyshock', 'psystrike', 'secret-sword']);

/** Talents et objets dont l'effet est pris en compte par le calculateur. */
export const DAMAGE_ABILITIES = new Set([
  'adaptability', 'huge-power', 'pure-power', 'technician', 'guts', 'hustle', 'tinted-lens', 'scrappy', 'minds-eye', 'pixilate', 'aerilate',
  'refrigerate', 'galvanize', 'normalize', 'sniper', 'water-bubble', 'steelworker', 'dragons-maw', 'transistor', 'rocky-payload',
  'thick-fat', 'heatproof', 'purifying-salt', 'fluffy', 'filter', 'solid-rock', 'prism-armor', 'multiscale', 'shadow-shield', 'fur-coat',
  'ice-scales', 'wonder-guard', 'dry-skin', ...Object.keys(IMMUNE),
]);
export const DAMAGE_ITEMS = new Set(['life-orb', 'choice-band', 'choice-specs', 'expert-belt', 'assault-vest', 'eviolite', 'air-balloon', ...Object.keys(TYPE_BOOST_ITEMS), ...Object.keys(RESIST_BERRIES)]);

const TYPE_ABILITIES: Record<string, TypeName> = { steelworker: 'steel', 'dragons-maw': 'dragon', transistor: 'electric', 'rocky-payload': 'rock' };
const ATE = new Set(['pixilate', 'aerilate', 'refrigerate', 'galvanize']);

export function calculateDamage(attacker: SideInput, defender: SideInput, move: MoveInput, field: FieldInput): DamageResult {
  const notes: string[] = [];
  const aStats = sideStats(attacker);
  const dStats = sideStats(defender);
  const defenderHp = dStats[0]!;
  const physical = move.damageClass === 'physical';
  const moveType = moveTypeWith(move.type, attacker.ability);
  const aAb = attacker.ability;
  const dAb = defender.ability;

  // Efficacité (immunités de talent et d'objet, Querelleur).
  let effectiveness = 1;
  for (const t of defender.types) effectiveness *= applyOffense(defensiveMultiplier(moveType, [t]), moveType, t, aAb);
  if ((dAb && IMMUNE[dAb] === moveType) || (defender.item && IMMUNE[defender.item] === moveType)) {
    effectiveness = 0;
    notes.push('immune');
  }
  if (dAb === 'wonder-guard' && effectiveness <= 1) effectiveness = 0;
  const empty = (): DamageResult => ({ rolls: Array(16).fill(0), min: 0, max: 0, defenderHp, effectiveness: 0, moveType, stab: false, attack: 0, defense: 0, notes });
  if (effectiveness === 0 || move.power <= 0) return empty();

  // Puissance.
  const bpMods: number[] = [];
  if (aAb === 'technician' && move.power <= 60) bpMods.push(6144);
  if (aAb && ATE.has(aAb) && move.type === 'normal') bpMods.push(4915);
  if (attacker.item && TYPE_BOOST_ITEMS[attacker.item] === moveType) bpMods.push(4915);
  if (dAb === 'dry-skin' && moveType === 'fire') bpMods.push(5120);
  const power = Math.max(1, applyMod(move.power, chainMods(bpMods)));

  // Attaque : Prise de Bec, Psykoud… ; un coup critique ignore les baisses d'attaque.
  const atkIndex = move.slug === 'body-press' ? 2 : physical ? 1 : 3;
  const atkSide = move.slug === 'foul-play' ? defender : attacker;
  const atkStats = move.slug === 'foul-play' ? dStats : aStats;
  const atkStage = atkSide.stages[atkIndex] ?? 0;
  let attack = applyStage(atkStats[atkIndex]!, field.critical && atkStage < 0 ? 0 : atkStage);
  if (physical && (aAb === 'huge-power' || aAb === 'pure-power')) attack *= 2;
  if (physical && aAb === 'hustle') attack = applyMod(attack, 6144);
  const atkMods: number[] = [];
  if (physical && attacker.item === 'choice-band') atkMods.push(6144);
  if (!physical && attacker.item === 'choice-specs') atkMods.push(6144);
  if (physical && aAb === 'guts' && attacker.burned) atkMods.push(6144);
  if (aAb && TYPE_ABILITIES[aAb] === moveType) atkMods.push(6144);
  if (aAb === 'water-bubble' && moveType === 'water') atkMods.push(8192);
  if (dAb === 'thick-fat' && (moveType === 'fire' || moveType === 'ice')) atkMods.push(2048);
  if ((dAb === 'heatproof' || dAb === 'water-bubble') && moveType === 'fire') atkMods.push(2048);
  if (dAb === 'purifying-salt' && moveType === 'ghost') atkMods.push(2048);
  attack = Math.max(1, applyMod(attack, chainMods(atkMods)));

  // Défense : un coup critique ignore les hausses de défense.
  const defIndex = physical || PHYSICAL_DEFENSE.has(move.slug) ? 2 : 4;
  const defStage = defender.stages[defIndex] ?? 0;
  let defense = applyStage(dStats[defIndex]!, field.critical && defStage > 0 ? 0 : defStage);
  if (field.weather === 'sand' && defIndex === 4 && defender.types.includes('rock')) defense = applyMod(defense, 6144);
  if (field.weather === 'snow' && defIndex === 2 && defender.types.includes('ice')) defense = applyMod(defense, 6144);
  const defMods: number[] = [];
  if (defIndex === 4 && defender.item === 'assault-vest') defMods.push(6144);
  if (defender.item === 'eviolite') defMods.push(6144);
  if (defIndex === 2 && dAb === 'fur-coat') defMods.push(8192);
  defense = Math.max(1, applyMod(defense, chainMods(defMods)));

  let base = Math.floor(Math.floor((Math.floor((2 * attacker.level) / 5 + 2) * power * attack) / defense) / 50) + 2;

  // Météo, critique.
  if ((field.weather === 'sun' && moveType === 'fire') || (field.weather === 'rain' && moveType === 'water')) base = applyMod(base, 6144);
  if ((field.weather === 'sun' && moveType === 'water') || (field.weather === 'rain' && moveType === 'fire')) base = applyMod(base, 2048);
  if (field.critical) base = Math.floor(base * (aAb === 'sniper' ? 2.25 : 1.5));

  const stab = attacker.types.includes(moveType);
  const stabMod = stab ? (aAb === 'adaptability' ? 8192 : 6144) : 4096;

  // Multiplicateurs finaux.
  const finalMods: number[] = [];
  if (field.screen && !field.critical) finalMods.push(2048);
  if ((dAb === 'multiscale' || dAb === 'shadow-shield')) finalMods.push(2048);
  if (dAb === 'fluffy' && moveType === 'fire') finalMods.push(8192);
  if (dAb === 'ice-scales' && !physical) finalMods.push(2048);
  if ((dAb === 'filter' || dAb === 'solid-rock' || dAb === 'prism-armor') && effectiveness > 1) finalMods.push(3072);
  if (aAb === 'tinted-lens' && effectiveness < 1) finalMods.push(8192);
  if (attacker.item === 'expert-belt' && effectiveness > 1) finalMods.push(4915);
  if (attacker.item === 'life-orb') finalMods.push(5324);
  const berry = defender.item ? RESIST_BERRIES[defender.item] : undefined;
  if (berry === moveType && (effectiveness > 1 || berry === 'normal')) finalMods.push(2048);
  const finalMod = chainMods(finalMods);

  const rolls: number[] = [];
  for (let r = 85; r <= 100; r++) {
    let d = Math.floor((base * r) / 100);
    d = applyMod(d, stabMod);
    d = Math.floor(d * effectiveness);
    if (attacker.burned && physical && aAb !== 'guts' && move.slug !== 'facade') d = Math.floor(d / 2);
    d = applyMod(d, finalMod);
    rolls.push(Math.max(1, d));
  }
  return { rolls, min: rolls[0]!, max: rolls[15]!, defenderHp, effectiveness, moveType, stab, attack, defense, notes };
}

/**
 * Coups nécessaires pour mettre K.O. (PV pleins) : le plus petit nombre n (1 à 4) avec une
 * chance non nulle, et cette chance (0 à 1). Au-delà de 4, estimation sans probabilité.
 */
export function koChance(rolls: readonly number[], hp: number): { hits: number; chance: number } | null {
  if (rolls[rolls.length - 1]! <= 0) return null;
  // Distribution des dégâts cumulés (16 tirages équiprobables par coup).
  let dist = new Map<number, number>([[0, 1]]);
  for (let n = 1; n <= 4; n++) {
    const next = new Map<number, number>();
    for (const [sum, p] of dist) for (const r of rolls) next.set(Math.min(hp, sum + r), (next.get(Math.min(hp, sum + r)) ?? 0) + p / rolls.length);
    dist = next;
    const chance = dist.get(hp) ?? 0;
    if (chance > 0) return { hits: n, chance: Math.min(1, chance) };
  }
  return { hits: Math.ceil(hp / rolls[rolls.length - 1]!), chance: 1 };
}
