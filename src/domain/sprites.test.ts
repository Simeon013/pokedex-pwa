import { describe, expect, it } from 'vitest';
import type { SpriteUrls } from './models';
import { artworkUrl, availableViews, hasBack, hasFemaleVariant, homeUrl, optimizedUrl, pixelSpriteUrl, spriteCandidates, spriteFor } from './sprites';

const base: SpriteUrls = {
  artwork: 'a.png', artworkShiny: 'a-s.png',
  front: 'f.png', frontShiny: 'f-s.png', back: 'b.png', backShiny: null,
  animated: 'an.gif', animatedShiny: 'an-s.gif', animatedBack: null, animatedBackShiny: null,
  home: 'h.png', homeShiny: 'h-s.png',
  frontFemale: 'f-f.png', frontShinyFemale: null, backFemale: null, backShinyFemale: null,
  animatedFemale: null, animatedShinyFemale: null, animatedBackFemale: null, animatedBackShinyFemale: null,
  homeFemale: null, homeShinyFemale: null,
};

describe('sprites', () => {
  it('URLs dérivées de l’identifiant', () => {
    expect(artworkUrl(25, true)).toMatch(/official-artwork\/shiny\/25\.png$/);
    expect(spriteCandidates(25)).toHaveLength(3);
  });

  it('choisit la bonne variante', () => {
    expect(spriteFor(base, 'artwork', { shiny: true, back: false, female: false })).toBe('a-s.png');
    expect(spriteFor(base, 'pixel', { shiny: false, back: true, female: false })).toBe('b.png');
    expect(spriteFor(base, 'pixel', { shiny: false, back: false, female: true })).toBe('f-f.png');
    // Femelle absente : repli sur le mâle.
    expect(spriteFor(base, 'home', { shiny: true, back: false, female: true })).toBe('h-s.png');
    // Shiny de dos absent : pas de repli sur la version normale.
    expect(spriteFor(base, 'pixel', { shiny: true, back: true, female: false })).toBeNull();
  });

  it('vues et options disponibles', () => {
    expect(availableViews(base)).toEqual(['artwork', 'home', 'animated', 'pixel']);
    expect(availableViews({ ...base, animated: null, home: null })).toEqual(['artwork', 'pixel']);
    expect(hasBack(base, 'pixel')).toBe(true);
    expect(hasBack(base, 'animated')).toBe(false);
    expect(hasFemaleVariant(base, 'pixel')).toBe(true);
    expect(hasFemaleVariant(base, 'home')).toBe(false);
  });
});

describe('optimizedUrl', () => {
  it('redimensionne les artworks en WebP, garde la terminaison du fichier', () => {
    const u = optimizedUrl(artworkUrl(25), 140);
    expect(u).toBe('https://wsrv.nl/?w=384&output=webp&q=82&url=raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png');
    expect(optimizedUrl(homeUrl(6, true), 360)).toContain('w=720');
  });
  it('laisse intacts les sprites pixel et les GIF', () => {
    expect(optimizedUrl(pixelSpriteUrl(25), 96)).toBe(pixelSpriteUrl(25));
    const gif = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/25.gif';
    expect(optimizedUrl(gif, 200)).toBe(gif);
  });
});
