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
    const rows = teamDefense([['fire', 'flying'], ['water'], ['grass', 'poison']]);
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
    const cov = teamCoverage([['electric'], ['ground', 'water']]);
    expect(cov.find((c) => c.type === 'water')).toEqual({ type: 'water', best: 2, by: [0] });
    expect(cov.find((c) => c.type === 'fire')).toEqual({ type: 'fire', best: 2, by: [1] });
    expect(cov.find((c) => c.type === 'normal')).toEqual({ type: 'normal', best: 1, by: [0, 1] });
    expect(teamCoverage([]).every((c) => c.best === 1 && c.by.length === 0)).toBe(true);
  });

  it('alertes : faiblesse partagée sans réponse, types non couverts', () => {
    const members: Array<['fire' | 'rock' | 'ground' | 'electric']> = [['fire'], ['rock'], ['ground'], ['electric']];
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
  });
});
