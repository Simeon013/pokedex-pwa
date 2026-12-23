import { describe, expect, it } from 'vitest';
import type { MoveInfo } from './moves';
import { attackTypes, decodeTeam, encodeTeam, teamCoverage, teamDefense, teamWarnings } from './team';

const move = (type: MoveInfo['type'], damageClass: MoveInfo['damageClass'] = 'special'): MoveInfo => ({
  type,
  damageClass,
  power: 90,
  accuracy: 100,
  pp: 15,
  priority: 0,
  names: { en: type },
  descriptions: {},
});
const table = { thunderbolt: move('electric'), surf: move('water'), 'thunder-wave': move('electric', 'status'), earthquake: move('ground', 'physical') };

describe('équipe', () => {
  it('défense : multiplicateurs par membre et totaux', () => {
    const rows = teamDefense([{ types: ['fire', 'flying'] }, { types: ['water'] }, { types: ['grass', 'poison'] }]);
    const rock = rows.find((r) => r.type === 'rock')!;
    expect(rock.multipliers).toEqual([4, 1, 1]);
    const ground = rows.find((r) => r.type === 'ground')!;
    expect(ground).toMatchObject({ multipliers: [0, 1, 1], weak: 0, resist: 0, immune: 1 });
    const fire = rows.find((r) => r.type === 'fire')!;
    expect(fire).toMatchObject({ weak: 1, resist: 2 });
    expect(rows).toHaveLength(18);
  });

  it('types offensifs : attaques offensives, sinon types du Pokémon', () => {
    expect(attackTypes(['electric'], ['thunderbolt', 'surf', 'thunder-wave'], table)).toEqual(['electric', 'water']);
    expect(attackTypes(['electric'], ['thunder-wave'], table)).toEqual(['electric']);
    expect(attackTypes(['fire', 'flying'], [], table)).toEqual(['fire', 'flying']);
    expect(attackTypes(['fire'], ['unknown-move'], null)).toEqual(['fire']);
  });

  it('couverture : meilleur multiplicateur et membres qui l’obtiennent', () => {
    const cov = teamCoverage([{ types: ['electric'] }, { types: ['ground', 'water'] }]);
    expect(cov.find((c) => c.type === 'water')).toEqual({ type: 'water', best: 2, by: [0] });
    expect(cov.find((c) => c.type === 'fire')).toEqual({ type: 'fire', best: 2, by: [1] });
    expect(cov.find((c) => c.type === 'normal')).toEqual({ type: 'normal', best: 1, by: [0, 1] });
    expect(teamCoverage([]).every((c) => c.best === 1 && c.by.length === 0)).toBe(true);
  });

  it('alertes : faiblesse partagée sans réponse, types non couverts', () => {
    const members = (['fire', 'rock', 'ground', 'electric'] as const).map((type) => ({ types: [type] }));
    const defense = teamDefense(members);
    const warnings = teamWarnings(defense, teamCoverage(members), 4);
    expect(warnings).toContainEqual({ kind: 'shared-weakness', type: 'water', count: 3 });
    // Sol : Feu, Roche et Électrik faibles, personne ne résiste.
    expect(warnings).toContainEqual({ kind: 'shared-weakness', type: 'ground', count: 3 });
    // Combat : seule la Roche est faible, pas d'alerte.
    expect(warnings.some((w) => w.kind === 'shared-weakness' && w.type === 'fighting')).toBe(false);
    const notCovered = warnings.find((w) => w.kind === 'not-covered');
    expect(notCovered && notCovered.kind === 'not-covered' && notCovered.types).toContain('normal');
    expect(teamWarnings([], [], 0)).toEqual([]);
  });

  it('partage : aller-retour et entrées invalides ignorées', () => {
    const members = [{ id: 25, moves: ['thunderbolt', 'surf'] }, { id: 6, moves: [] }];
    expect(encodeTeam(members)).toBe('25:thunderbolt.surf,6');
    expect(decodeTeam(encodeTeam(members))).toEqual(members);
    expect(decodeTeam('25:a.b.c.d.e,x,-3,6:Bad Move.ok,1,2,3,4,5,7')).toEqual([
      { id: 25, moves: ['a', 'b', 'c', 'd'] },
      { id: 6, moves: ['ok'] },
      { id: 1, moves: [] },
      { id: 2, moves: [] },
      { id: 3, moves: [] },
      { id: 4, moves: [] },
    ]);
    expect(decodeTeam(null)).toEqual([]);
    // Talent et objet : champs optionnels, attaques vides possibles.
    const full = [{ id: 94, moves: ['shadow-ball'], ability: 'cursed-body', item: 'life-orb' }, { id: 330, moves: [], ability: 'levitate' }, { id: 6, moves: [], item: 'charcoal' }];
    expect(encodeTeam(full)).toBe('94:shadow-ball:cursed-body:life-orb,330::levitate,6:::charcoal');
    expect(decodeTeam(encodeTeam(full))).toEqual(full);
    expect(decodeTeam('25::Bad Ability:light-ball')).toEqual([{ id: 25, moves: [], item: 'light-ball' }]);
  });

  it('talents et objets en défense', () => {
    // Motisma (Électrik/Spectre) Lévitation : immunisé au Sol ; Ballon : pareil, objet.
    const rows = teamDefense([
      { types: ['electric', 'ghost'], ability: 'levitate' },
      { types: ['steel'], item: 'air-balloon' },
      { types: ['water', 'ground'], ability: 'filter' },
      { types: ['normal'], ability: 'thick-fat', item: 'occa-berry' },
      { types: ['bug', 'ghost'], ability: 'wonder-guard' },
      { types: ['water'], ability: 'dry-skin' },
    ]);
    const row = (type: string) => rows.find((r) => r.type === type)!;
    expect(row('ground').multipliers.slice(0, 2)).toEqual([0, 0]);
    expect(row('ground').sources.slice(0, 2)).toEqual(['ability', 'item']);
    // Filtre : ×4 Plante → ×3.
    expect(row('grass').multipliers[2]).toBe(3);
    // Isograisse : Feu ½ (×1 de base, la baie Occa n'agit pas : plus super efficace).
    expect(row('fire').multipliers[3]).toBe(0.5);
    expect(row('fire').sources[3]).toBe('ability');
    // Garde Mystik : seul le super efficace touche.
    expect(row('water').multipliers[4]).toBe(0);
    expect(row('fire').multipliers[4]).toBe(2);
    expect(row('fire').sources[4]).toBeNull();
    // Peau Sèche : Eau ×0, Feu ×0,5 × 1,25.
    expect(row('water').multipliers[5]).toBe(0);
    expect(row('fire').multipliers[5]).toBe(0.625);
    expect(row('ground').weak).toBe(0);
    expect(row('ground').immune).toBe(3);
  });

  it('talents en attaque : Peau Féérique, Querelleur, Lentiteintée', () => {
    expect(attackTypes(['normal'], [], null, 'pixilate')).toEqual(['fairy']);
    const cov = teamCoverage([{ types: ['normal'], ability: 'scrappy' }]);
    expect(cov.find((c) => c.type === 'ghost')!.best).toBe(1);
    const tinted = teamCoverage([{ types: ['bug'], ability: 'tinted-lens' }]);
    expect(tinted.find((c) => c.type === 'fire')!.best).toBe(1);
    expect(tinted.find((c) => c.type === 'grass')!.best).toBe(2);
  });
});
