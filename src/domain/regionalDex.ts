/**
 * Pokédex régionaux : ordre et numéros propres à chaque jeu (« n° 001 de Paldea : Poussacha »).
 * Les listes viennent de PokeAPI (endpoint pokedex), embarquées dans public/data/dexes.json.
 */
import type { Lang } from './models';

export interface DexInfo {
  slug: string;
  name: Partial<Record<Lang, string>> & { en: string };
  games: Partial<Record<Lang, string>> & { en: string };
}

/** Un Pokédex par région et par jeu (la version la plus complète quand il y en a plusieurs). */
export const DEXES: DexInfo[] = [
  { slug: 'kanto', name: { fr: 'Kanto', en: 'Kanto' }, games: { fr: 'Rouge, Bleu et Jaune', en: 'Red, Blue and Yellow' } },
  { slug: 'updated-johto', name: { fr: 'Johto', en: 'Johto' }, games: { fr: 'Or HeartGold et Argent SoulSilver', en: 'HeartGold and SoulSilver' } },
  { slug: 'updated-hoenn', name: { fr: 'Hoenn', en: 'Hoenn' }, games: { fr: 'Rubis Oméga et Saphir Alpha', en: 'Omega Ruby and Alpha Sapphire' } },
  { slug: 'extended-sinnoh', name: { fr: 'Sinnoh', en: 'Sinnoh' }, games: { fr: 'Platine', en: 'Platinum' } },
  { slug: 'updated-unova', name: { fr: 'Unys', en: 'Unova' }, games: { fr: 'Noir 2 et Blanc 2', en: 'Black 2 and White 2' } },
  { slug: 'kalos-central', name: { fr: 'Kalos Centre', en: 'Central Kalos' }, games: { fr: 'X et Y', en: 'X and Y' } },
  { slug: 'kalos-coastal', name: { fr: 'Kalos Côte', en: 'Coastal Kalos' }, games: { fr: 'X et Y', en: 'X and Y' } },
  { slug: 'kalos-mountain', name: { fr: 'Kalos Monts', en: 'Mountain Kalos' }, games: { fr: 'X et Y', en: 'X and Y' } },
  { slug: 'updated-alola', name: { fr: 'Alola', en: 'Alola' }, games: { fr: 'Ultra-Soleil et Ultra-Lune', en: 'Ultra Sun and Ultra Moon' } },
  { slug: 'galar', name: { fr: 'Galar', en: 'Galar' }, games: { fr: 'Épée et Bouclier', en: 'Sword and Shield' } },
  { slug: 'isle-of-armor', name: { fr: 'Isolarmure', en: 'Isle of Armor' }, games: { fr: 'Épée et Bouclier', en: 'Sword and Shield' } },
  { slug: 'crown-tundra', name: { fr: 'Couronneige', en: 'Crown Tundra' }, games: { fr: 'Épée et Bouclier', en: 'Sword and Shield' } },
  { slug: 'hisui', name: { fr: 'Hisui', en: 'Hisui' }, games: { fr: 'Légendes Pokémon : Arceus', en: 'Legends: Arceus' } },
  { slug: 'paldea', name: { fr: 'Paldea', en: 'Paldea' }, games: { fr: 'Écarlate et Violet', en: 'Scarlet and Violet' } },
  { slug: 'kitakami', name: { fr: 'Septentria', en: 'Kitakami' }, games: { fr: 'Écarlate et Violet', en: 'Scarlet and Violet' } },
  { slug: 'blueberry', name: { fr: 'Académie Myrtille', en: 'Blueberry Academy' }, games: { fr: 'Écarlate et Violet', en: 'Scarlet and Violet' } },
  { slug: 'lumiose-city', name: { fr: 'Illumis', en: 'Lumiose City' }, games: { fr: 'Légendes Pokémon : Z-A', en: 'Legends: Z-A' } },
];

/** Contenu de dexes.json : numéros d'espèce dans l'ordre du Pokédex, à partir du n° `start`. */
export type DexesFile = Record<string, { start: number; ids: number[] }>;

/** Région des formes régionales propres à un Pokédex (Raichu d'Alola dans le Pokédex d'Alola). */
const FORM_REGION: Record<string, string> = {
  'updated-alola': 'alola', galar: 'galar', 'isle-of-armor': 'galar', 'crown-tundra': 'galar', hisui: 'hisui', paldea: 'paldea', kitakami: 'paldea', blueberry: 'paldea',
};
export const dexFormRegion = (slug: string) => FORM_REGION[slug];

export const dexInfo = (slug: string | null | undefined) => DEXES.find((d) => d.slug === slug);
export const dexLabel = (d: DexInfo, lang: Lang) => d.name[lang] ?? d.name.en;
export const dexGames = (d: DexInfo, lang: Lang) => d.games[lang] ?? d.games.en;

/** Numéro régional de chaque espèce (n° national → n° régional). */
export function dexNumbers(dex: { start: number; ids: readonly number[] }): Map<number, number> {
  const m = new Map<number, number>();
  dex.ids.forEach((id, i) => {
    if (!m.has(id)) m.set(id, dex.start + i);
  });
  return m;
}
