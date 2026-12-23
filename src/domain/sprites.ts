/**
 * URLs des sprites à partir d'un identifiant, sans avoir besoin de la fiche détaillée
 * (utile pour la liste : l'index ne stocke pas les URLs).
 */
import type { SpriteUrls } from './models';

export const SPRITE_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';

export function artworkUrl(id: number, shiny = false): string {
  return `${SPRITE_BASE}/other/official-artwork/${shiny ? 'shiny/' : ''}${id}.png`;
}

export function homeUrl(id: number, shiny = false): string {
  return `${SPRITE_BASE}/other/home/${shiny ? 'shiny/' : ''}${id}.png`;
}

export function pixelSpriteUrl(id: number, shiny = false): string {
  return `${SPRITE_BASE}/${shiny ? 'shiny/' : ''}${id}.png`;
}

/**
 * Version redimensionnée et convertie en WebP par wsrv.nl (service libre de redimensionnement
 * d'images). Un artwork de 475 px pèse ~145 Ko en PNG, ~12 Ko en WebP à 192 px. Seuls les
 * artworks et rendus HOME en profitent (les sprites pixel et GIF restent intacts) ; l'URL
 * d'origine sert toujours de repli si le service ne répond pas.
 */
export const IMAGE_CDN = 'https://wsrv.nl/';
const WIDTHS = [128, 192, 256, 384, 512, 720];

export function isOptimizable(url: string): boolean {
  return url.startsWith(SPRITE_BASE) && /\/other\/(official-artwork|home)\/.*\.png$/.test(url);
}

export function optimizedUrl(url: string, displayWidth: number, dpr = 2): string {
  if (!isOptimizable(url)) return url;
  const target = displayWidth * dpr;
  const w = WIDTHS.find((x) => x >= target) ?? WIDTHS[WIDTHS.length - 1]!;
  // Le paramètre `url` est placé en dernier : l'URL garde la terminaison du fichier d'origine.
  return `${IMAGE_CDN}?w=${w}&output=webp&q=82&url=${url.replace(/^https:\/\//, '')}`;
}

/** Chaîne de repli : artwork officiel → rendu HOME → sprite pixel. */
export function spriteCandidates(id: number, shiny = false): string[] {
  return [artworkUrl(id, shiny), homeUrl(id, shiny), pixelSpriteUrl(id, shiny)];
}

/* ---------- Choix d'un visuel dans une fiche détaillée ---------- */


export const SPRITE_VIEWS = ['artwork', 'home', 'animated', 'pixel'] as const;
export type SpriteView = (typeof SPRITE_VIEWS)[number];

export interface SpriteChoice {
  shiny: boolean;
  back: boolean;
  female: boolean;
}

/** Visuels pixélisés (rendu net sans lissage). */
export const PIXEL_VIEWS: ReadonlySet<SpriteView> = new Set(['pixel']);

/**
 * URL du visuel demandé, avec repli raisonnable : femelle → mâle, puis shiny absent → null
 * (on n'affiche jamais un visuel normal à la place d'un shiny).
 */
export function spriteFor(s: SpriteUrls, view: SpriteView, c: SpriteChoice): string | null {
  const pick = (male: string | null, female: string | null) => (c.female ? (female ?? male) : male);
  switch (view) {
    case 'artwork':
      return c.shiny ? s.artworkShiny : s.artwork;
    case 'home':
      return c.shiny ? pick(s.homeShiny, s.homeShinyFemale) : pick(s.home, s.homeFemale);
    case 'animated':
      if (c.back) return c.shiny ? pick(s.animatedBackShiny, s.animatedBackShinyFemale) : pick(s.animatedBack, s.animatedBackFemale);
      return c.shiny ? pick(s.animatedShiny, s.animatedShinyFemale) : pick(s.animated, s.animatedFemale);
    case 'pixel':
      if (c.back) return c.shiny ? pick(s.backShiny, s.backShinyFemale) : pick(s.back, s.backFemale);
      return c.shiny ? pick(s.frontShiny, s.frontShinyFemale) : pick(s.front, s.frontFemale);
  }
}

/** Vues disponibles pour ce Pokémon (au moins un visuel normal). */
export function availableViews(s: SpriteUrls): SpriteView[] {
  return SPRITE_VIEWS.filter((v) => spriteFor(s, v, { shiny: false, back: false, female: false }) !== null);
}

export function hasBack(s: SpriteUrls, view: SpriteView): boolean {
  return (view === 'animated' && s.animatedBack !== null) || (view === 'pixel' && s.back !== null);
}

export function hasFemaleVariant(s: SpriteUrls, view: SpriteView): boolean {
  switch (view) {
    case 'artwork':
      return false;
    case 'home':
      return s.homeFemale !== null;
    case 'animated':
      return s.animatedFemale !== null;
    case 'pixel':
      return s.frontFemale !== null;
  }
}
