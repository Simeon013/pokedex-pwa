import { beforeEach, describe, expect, it } from 'vitest';
import { messagesFor, translate } from '@/i18n';
import { exportCollection, useCollection } from './collection';
import { selectFilterState, useFilters } from './filters';
import { useTeams } from './teams';

beforeEach(() => {
  useCollection.getState().clear();
  useFilters.getState().reset();
  useTeams.getState().clear();
});

describe('collection', () => {
  it('bascule les favoris', () => {
    expect(useCollection.getState().toggle('favorites', 25)).toBe(true);
    expect(useCollection.getState().favorites).toEqual([25]);
    expect(useCollection.getState().toggle('favorites', 25)).toBe(false);
    expect(useCollection.getState().favorites).toEqual([]);
  });
  it('capturé ou shiny implique vu', () => {
    useCollection.getState().set('caught', 6, true);
    useCollection.getState().set('shinyFound', 150, true);
    expect(useCollection.getState().seen.sort()).toEqual([150, 6].sort());
  });
  it('export puis import', () => {
    useCollection.getState().set('favorites', 1, true);
    const json = exportCollection(useCollection.getState());
    useCollection.getState().clear();
    expect(useCollection.getState().importData(JSON.parse(json))).toBe(true);
    expect(useCollection.getState().favorites).toEqual([1]);
    expect(useCollection.getState().importData({ nope: 1 })).toBe(false);
    expect(useCollection.getState().importData({ favorites: ['x'] })).toBe(false);
  });
});

describe('équipes', () => {
  it('crée l’équipe au premier ajout, 6 membres au plus', () => {
    const t = useTeams.getState();
    for (const id of [1, 4, 7, 25, 25, 133]) expect(t.addMember(id, 'Équipe 1')).toBe(true);
    expect(useTeams.getState().addMember(150, 'Équipe 1')).toBe(false);
    const team = useTeams.getState().teams[0]!;
    expect(team.name).toBe('Équipe 1');
    expect(team.members.map((m) => m.id)).toEqual([1, 4, 7, 25, 25, 133]);
    expect(useTeams.getState().activeId).toBe(team.id);
  });
  it('attaques : 4 au plus, sans doublon ni trou', () => {
    const t = useTeams.getState();
    t.addMember(25, 'A');
    const id = useTeams.getState().activeId!;
    t.setMove(id, 0, 0, 'thunderbolt');
    t.setMove(id, 0, 1, 'surf');
    t.setMove(id, 0, 2, 'thunderbolt');
    t.setMove(id, 0, 4, 'nope');
    expect(useTeams.getState().teams[0]!.members[0]!.moves).toEqual(['thunderbolt', 'surf']);
    t.setMove(id, 0, 0, null);
    expect(useTeams.getState().teams[0]!.members[0]!.moves).toEqual(['surf']);
  });
  it('réordonne, retire, supprime l’équipe active', () => {
    const t = useTeams.getState();
    const first = t.create('A', [{ id: 1, moves: [] }, { id: 4, moves: [] }]);
    t.moveMember(first, 0, 1);
    t.moveMember(first, 1, 1);
    expect(useTeams.getState().teams[0]!.members.map((m) => m.id)).toEqual([4, 1]);
    t.removeMember(first, 0);
    expect(useTeams.getState().teams[0]!.members.map((m) => m.id)).toEqual([1]);
    const second = t.create('B');
    t.rename(second, '  ');
    expect(useTeams.getState().teams[1]!.name).toBe('B');
    t.remove(second);
    expect(useTeams.getState().activeId).toBe(first);
  });
});

describe('filtres', () => {
  it('bascule types et générations, tri par défaut descendant pour les stats', () => {
    const f = useFilters.getState();
    f.toggleType('fire');
    f.toggleGeneration(3);
    f.toggleGeneration(1);
    f.setSort('speed');
    const s = selectFilterState(useFilters.getState());
    expect(s.types).toEqual(['fire']);
    expect(s.generations).toEqual([1, 3]);
    expect(s).toMatchObject({ sort: 'speed', dir: 'desc' });
    useFilters.getState().setSort('name');
    expect(useFilters.getState().dir).toBe('asc');
    useFilters.getState().reset();
    expect(useFilters.getState().types).toEqual([]);
  });
});

describe('i18n', () => {
  it('traduit et interpole, repli anglais pour les autres langues', () => {
    expect(translate(messagesFor('fr'), 'types.electric')).toBe('Électrik');
    expect(translate(messagesFor('fr'), 'filters.showResults', { count: 3 })).toBe('Afficher 3 résultats');
    expect(translate(messagesFor('de'), 'types.electric')).toBe('Electric');
  });
});
