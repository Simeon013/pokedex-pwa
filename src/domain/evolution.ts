/**
 * Conversion des chaînes d'évolution PokeAPI en arbre de nœuds avec conditions structurées.
 * La mise en texte localisée est faite par `src/components/detail/EvolutionTree.tsx` (ConditionLabel).
 */
import type { ChainLink, EvolutionChain, EvolutionDetail } from '../api/types';
import { idFromUrl } from '../api/pokeapi';
import type { EvolutionCondition, EvolutionMethod, EvolutionNode } from './models';

export function conditionsFromDetail(d: EvolutionDetail): EvolutionCondition[] {
  const c: EvolutionCondition[] = [];
  if (d.min_level != null) c.push({ kind: 'level', value: d.min_level });
  if (d.item) c.push({ kind: 'item', item: d.item.name });
  if (d.held_item) c.push({ kind: 'held-item', item: d.held_item.name });
  if (d.min_happiness != null) c.push({ kind: 'happiness', value: d.min_happiness });
  if (d.min_affection != null) c.push({ kind: 'affection', value: d.min_affection });
  if (d.min_beauty != null) c.push({ kind: 'beauty', value: d.min_beauty });
  if (d.known_move) c.push({ kind: 'known-move', move: d.known_move.name });
  if (d.known_move_type) c.push({ kind: 'known-move-type', type: d.known_move_type.name });
  if (d.location) c.push({ kind: 'location', location: d.location.name });
  if (d.party_species) c.push({ kind: 'party-species', species: d.party_species.name });
  if (d.party_type) c.push({ kind: 'party-type', type: d.party_type.name });
  if (d.trade_species) c.push({ kind: 'trade-species', species: d.trade_species.name });
  if (d.gender === 1) c.push({ kind: 'gender', value: 'female' });
  if (d.gender === 2) c.push({ kind: 'gender', value: 'male' });
  if (d.time_of_day === 'day' || d.time_of_day === 'night' || d.time_of_day === 'dusk') {
    c.push({ kind: 'time', value: d.time_of_day });
  }
  if (d.needs_overworld_rain) c.push({ kind: 'rain' });
  if (d.turn_upside_down) c.push({ kind: 'upside-down' });
  if (d.relative_physical_stats === 1) c.push({ kind: 'physical-stats', value: 'atk>def' });
  if (d.relative_physical_stats === 0) c.push({ kind: 'physical-stats', value: 'atk=def' });
  if (d.relative_physical_stats === -1) c.push({ kind: 'physical-stats', value: 'atk<def' });
  // Déclencheurs sans condition chiffrée (échange simple, mouvement spécial…) : on garde le déclencheur.
  if (c.length === 0 || (d.trigger.name !== 'level-up' && d.trigger.name !== 'use-item')) {
    c.push({ kind: 'trigger', trigger: d.trigger.name });
  }
  return c;
}

/**
 * Supprime les méthodes identiques (PokeAPI duplique parfois par jeu) et fusionne celles qui
 * ne diffèrent que par le lieu : « Niveau près d'une Pierre Mousse » existe dans 6 lieux
 * selon le jeu, on l'affiche en une seule méthode avec la liste des lieux.
 */
export function dedupeMethods(methods: EvolutionMethod[]): EvolutionMethod[] {
  const out: EvolutionMethod[] = [];
  const byKey = new Map<string, EvolutionMethod>();
  for (const m of methods) {
    const locations = m.conditions.flatMap((c) => (c.kind === 'location' ? [c.location] : []));
    const rest = m.conditions.filter((c) => c.kind !== 'location');
    const key = JSON.stringify({ trigger: m.trigger, rest, hasLocation: locations.length > 0 });
    const existing = byKey.get(key);
    if (!existing) {
      const copy: EvolutionMethod = { trigger: m.trigger, conditions: [...rest] };
      if (locations.length) copy.conditions.push({ kind: 'locations', locations: [...locations] });
      byKey.set(key, copy);
      out.push(copy);
    } else if (locations.length) {
      const loc = existing.conditions.find((c) => c.kind === 'locations');
      if (loc && loc.kind === 'locations') for (const l of locations) if (!loc.locations.includes(l)) loc.locations.push(l);
    }
  }
  // Un seul lieu : on revient à la condition simple.
  for (const m of out) {
    m.conditions = m.conditions.map((c) => (c.kind === 'locations' && c.locations.length === 1 ? { kind: 'location', location: c.locations[0]! } : c));
  }
  return out;
}

function linkToNode(link: ChainLink): EvolutionNode {
  return {
    speciesId: idFromUrl(link.species.url),
    slug: link.species.name,
    isBaby: link.is_baby,
    methods: dedupeMethods(link.evolution_details.map((d) => ({ trigger: d.trigger.name, conditions: conditionsFromDetail(d) }))),
    children: link.evolves_to.map(linkToNode),
  };
}

export function buildEvolutionTree(chain: EvolutionChain): EvolutionNode {
  return linkToNode(chain.chain);
}

/** Parcours en largeur : liste des espèces de l'arbre, par stade. */
export function evolutionStages(root: EvolutionNode): EvolutionNode[][] {
  const stages: EvolutionNode[][] = [];
  let level: EvolutionNode[] = [root];
  while (level.length > 0) {
    stages.push(level);
    level = level.flatMap((n) => n.children);
  }
  return stages;
}

export function findNode(root: EvolutionNode, speciesId: number): EvolutionNode | undefined {
  if (root.speciesId === speciesId) return root;
  for (const child of root.children) {
    const found = findNode(child, speciesId);
    if (found) return found;
  }
  return undefined;
}

export function countNodes(root: EvolutionNode): number {
  return 1 + root.children.reduce((n, c) => n + countNodes(c), 0);
}

/* ---------- Formes régionales ---------- */

export type FormRegion = 'alola' | 'galar' | 'hisui' | 'paldea';
const REGION_SLUG = /-(alola|galar|hisui|paldea)(?:-|$)/;

/**
 * Formes régionales par espèce : `variants.get(26)` → `{ alola: 10100 }`.
 * Formes spéciales écartées (Totem, Pikachu casquette, Darmanitan Transe) ; pour plusieurs
 * formes d'une même région (Tauros de Paldea), la première.
 */
export function regionalVariants(entries: ReadonlyArray<{ id: number; speciesId: number; slug: string; formKind?: string }>): Map<number, Partial<Record<FormRegion, number>>> {
  const out = new Map<number, Partial<Record<FormRegion, number>>>();
  for (const e of [...entries].sort((a, b) => a.id - b.id)) {
    if (e.formKind !== 'regional' || /totem|-cap|zen/.test(e.slug)) continue;
    const region = REGION_SLUG.exec(e.slug)?.[1] as FormRegion | undefined;
    if (!region) continue;
    const forms = out.get(e.speciesId) ?? {};
    forms[region] ??= e.id;
    out.set(e.speciesId, forms);
  }
  return out;
}

/** Régions dont au moins un membre de la chaîne a une forme régionale, dans l'ordre des jeux. */
export function chainRegions(root: EvolutionNode, variants: ReadonlyMap<number, Partial<Record<FormRegion, number>>>): FormRegion[] {
  const found = new Set<FormRegion>();
  const walk = (n: EvolutionNode) => {
    for (const r of Object.keys(variants.get(n.speciesId) ?? {})) found.add(r as FormRegion);
    n.children.forEach(walk);
  };
  walk(root);
  return (['alola', 'galar', 'hisui', 'paldea'] as const).filter((r) => found.has(r));
}

/** Région de la forme affichée sur une fiche (null pour une forme normale). */
export function regionOfForm(id: number, variants: ReadonlyMap<number, Partial<Record<FormRegion, number>>>): FormRegion | null {
  for (const forms of variants.values()) for (const [r, fid] of Object.entries(forms)) if (fid === id) return r as FormRegion;
  return null;
}
