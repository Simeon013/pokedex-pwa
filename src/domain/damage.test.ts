import { describe, expect, it } from 'vitest';
import { applyStage, calculateDamage, chainMods, koChance, pokeRound, type FieldInput, type SideInput } from './damage';

const neutral = [1, 1, 1, 1, 1, 1] as const;
const side = (p: Partial<SideInput>): SideInput => ({ base: [100, 100, 100, 100, 100, 100], types: ['normal'], level: 50, evs: [0, 0, 0, 0, 0, 0], natures: neutral, stages: [0, 0, 0, 0, 0, 0], ...p });
const field: FieldInput = { weather: 'none', screen: false, critical: false };

describe('calculateur de dégâts', () => {
  it('arrondis des jeux', () => {
    expect(pokeRound(49.5)).toBe(49);
    expect(pokeRound(49.51)).toBe(50);
    expect(chainMods([5324, 4915])).toBe(Math.round((5324 * 4915) / 4096));
    expect(applyStage(100, 1)).toBe(150);
    expect(applyStage(100, -1)).toBe(66);
    expect(applyStage(100, 6)).toBe(400);
    expect(applyStage(100, -6)).toBe(25);
  });

  it('exemple de référence : Givrali N.75 Crocs Givre sur Carchacrok → 168 à 196', () => {
    // Statistiques choisies pour donner Attaque 123 et Défense 163 au niveau 75 (EV 0, IV 31).
    // Atk : ⌊(2 × 63 + 31 + ⌊4/4⌋) × 75 / 100⌋ + 5 = 123 ; Déf : ⌊(2 × 90 + 31) × 75 / 100⌋ + 5 = 163.
    const glaceon = side({ base: [65, 63, 110, 130, 95, 65], types: ['ice'], level: 75, evs: [0, 4, 0, 0, 0, 0] });
    const garchomp = side({ base: [108, 130, 90, 80, 85, 102], types: ['dragon', 'ground'], level: 75 });
    const r = calculateDamage(glaceon, garchomp, { slug: 'ice-fang', type: 'ice', damageClass: 'physical', power: 65 }, field);
    expect(r.attack).toBe(123);
    expect(r.defense).toBe(163);
    expect(r.effectiveness).toBe(4);
    expect(r.min).toBe(168);
    expect(r.max).toBe(196);
  });

  it('immunités, Lévitation, Querelleur, Garde Mystik', () => {
    const ground = { slug: 'earthquake', type: 'ground' as const, damageClass: 'physical' as const, power: 100 };
    expect(calculateDamage(side({}), side({ types: ['flying'] }), ground, field).max).toBe(0);
    expect(calculateDamage(side({}), side({ ability: 'levitate' }), ground, field).max).toBe(0);
    expect(calculateDamage(side({}), side({ item: 'air-balloon' }), ground, field).max).toBe(0);
    const normal = { slug: 'tackle', type: 'normal' as const, damageClass: 'physical' as const, power: 40 };
    expect(calculateDamage(side({}), side({ types: ['ghost'] }), normal, field).max).toBe(0);
    expect(calculateDamage(side({ ability: 'scrappy' }), side({ types: ['ghost'] }), normal, field).max).toBeGreaterThan(0);
    expect(calculateDamage(side({}), side({ types: ['bug', 'ghost'], ability: 'wonder-guard' }), normal, field).max).toBe(0);
  });

  it('objets, talents, terrain, brûlure', () => {
    const tackle = { slug: 'tackle', type: 'normal' as const, damageClass: 'physical' as const, power: 80 };
    const base = calculateDamage(side({}), side({}), tackle, field);
    expect(base.stab).toBe(true);
    expect(calculateDamage(side({ item: 'choice-band' }), side({}), tackle, field).max).toBeGreaterThan(base.max * 1.4);
    expect(calculateDamage(side({ ability: 'huge-power' }), side({}), tackle, field).max).toBeGreaterThan(base.max * 1.9);
    expect(calculateDamage(side({ burned: true }), side({}), tackle, field).max).toBeLessThanOrEqual(Math.ceil(base.max / 2));
    expect(calculateDamage(side({ burned: true, ability: 'guts' }), side({}), tackle, field).max).toBeGreaterThan(base.max);
    expect(calculateDamage(side({}), side({}), tackle, { ...field, screen: true }).max).toBeLessThanOrEqual(Math.ceil(base.max / 2));
    expect(calculateDamage(side({}), side({}), tackle, { ...field, critical: true }).max).toBeGreaterThan(base.max * 1.4);
    // Critique : ignore la hausse de défense, l'écran.
    expect(calculateDamage(side({}), side({ stages: [0, 0, 6, 0, 0, 0] }), tackle, { ...field, critical: true, screen: true }).max).toBe(calculateDamage(side({}), side({}), tackle, { ...field, critical: true }).max);
    const fire = { slug: 'flamethrower', type: 'fire' as const, damageClass: 'special' as const, power: 90 };
    const f = calculateDamage(side({ types: ['fire'] }), side({}), fire, field).max;
    expect(calculateDamage(side({ types: ['fire'] }), side({}), fire, { ...field, weather: 'sun' }).max).toBeGreaterThan(f * 1.4);
    expect(calculateDamage(side({ types: ['fire'] }), side({}), fire, { ...field, weather: 'rain' }).max).toBeLessThan(f * 0.6);
    expect(calculateDamage(side({ types: ['fire'] }), side({ ability: 'thick-fat' }), fire, field).max).toBeLessThan(f * 0.6);
    expect(calculateDamage(side({ types: ['fire'] }), side({ types: ['grass'], item: 'occa-berry' }), fire, field).max).toBe(f);
  });

  it('chances de K.O.', () => {
    expect(koChance([50, 60], 50)).toEqual({ hits: 1, chance: 1 });
    expect(koChance([40, 60], 50)).toEqual({ hits: 1, chance: 0.5 });
    expect(koChance([30, 30], 50)).toEqual({ hits: 2, chance: 1 });
    expect(koChance([20, 30], 50)).toEqual({ hits: 2, chance: 0.75 });
    expect(koChance([10, 20], 50)).toEqual({ hits: 3, chance: 0.5 });
    expect(koChance([1, 1], 50)).toEqual({ hits: 50, chance: 1 });
    expect(koChance([0, 0], 50)).toBeNull();
  });
});
