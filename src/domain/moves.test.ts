import { describe, expect, it } from 'vitest';
import { defaultVersionGroup, isStab, methodGroup, versionGroupName, rowsFor, sortRows, toLearnset, versionGroupsOf, type MoveInfo, type MovesTable } from './moves';

const info = (o: Partial<MoveInfo> & { en: string }): MoveInfo => ({
  type: 'normal',
  damageClass: 'physical',
  power: null,
  accuracy: null,
  pp: 10,
  priority: 0,
  descriptions: {},
  ...o,
  names: { en: o.en, fr: o.names?.fr ?? o.en },
});

const table: MovesTable = {
  versionGroups: [
    { slug: 'red-blue', order: 1, generation: 1 },
    { slug: 'sword-shield', order: 22, generation: 8 },
    { slug: 'scarlet-violet', order: 25, generation: 9 },
  ],
  moves: {
    'thunder-shock': info({ en: 'Thunder Shock', names: { en: 'Thunder Shock', fr: 'Éclair' }, type: 'electric', damageClass: 'special', power: 40, accuracy: 100 }),
    growl: info({ en: 'Growl', names: { en: 'Growl', fr: 'Rugissement' }, damageClass: 'status', accuracy: 100 }),
    thunder: info({ en: 'Thunder', names: { en: 'Thunder', fr: 'Fatal-Foudre' }, type: 'electric', damageClass: 'special', power: 110, accuracy: 70 }),
    swift: info({ en: 'Swift', names: { en: 'Swift', fr: 'Météores' }, damageClass: 'special', power: 60 }),
  },
};

const raw = [
  {
    move: { name: 'thunder-shock' },
    version_group_details: [
      { level_learned_at: 1, version_group: { name: 'red-blue' }, move_learn_method: { name: 'level-up' } },
      { level_learned_at: 1, version_group: { name: 'scarlet-violet' }, move_learn_method: { name: 'level-up' } },
      { level_learned_at: 1, version_group: { name: 'scarlet-violet' }, move_learn_method: { name: 'level-up' } },
    ],
  },
  {
    move: { name: 'growl' },
    version_group_details: [
      { level_learned_at: 1, version_group: { name: 'scarlet-violet' }, move_learn_method: { name: 'level-up' } },
      { level_learned_at: 9, version_group: { name: 'scarlet-violet' }, move_learn_method: { name: 'level-up' } },
    ],
  },
  {
    move: { name: 'thunder' },
    version_group_details: [
      { level_learned_at: 0, version_group: { name: 'scarlet-violet' }, move_learn_method: { name: 'machine' } },
      { level_learned_at: 0, version_group: { name: 'scarlet-violet' }, move_learn_method: { name: 'reminder' } },
    ],
  },
];

describe('attaques', () => {
  it('regroupe par jeu et retire les doublons exacts', () => {
    const l = toLearnset(raw);
    expect(l['red-blue']).toEqual([['thunder-shock', 'level-up', 1]]);
    expect(l['scarlet-violet']).toHaveLength(5);
    expect(toLearnset(undefined)).toEqual({});
  });

  it('classe les méthodes rares dans « autres »', () => {
    expect(methodGroup('level-up')).toBe('level-up');
    expect(methodGroup('machine')).toBe('machine');
    expect(methodGroup('reminder')).toBe('other');
    expect(methodGroup('form-change')).toBe('other');
  });

  it('liste les jeux du plus récent au plus ancien', () => {
    const l = { ...toLearnset(raw), 'sword-shield': [] };
    expect(versionGroupsOf(l, table.versionGroups).map((v) => v.slug)).toEqual(['scarlet-violet', 'red-blue']);
  });

  it('nomme les groupes de versions', () => {
    expect(versionGroupName(['Épée', 'Bouclier'])).toBe('Épée / Bouclier');
    expect(versionGroupName(['Écarlate: Le Masque Turquoise', 'Violet: Le Masque Turquoise'])).toBe('Écarlate / Violet – Le Masque Turquoise');
    expect(versionGroupName(['Colosseum'])).toBe('Colosseum');
    expect(versionGroupName(['Légendes : Z-A'])).toBe('Légendes : Z-A');
  });

  it('choisit par défaut le jeu le plus récent avec des attaques par niveau', () => {
    const l = { ...toLearnset(raw), champions: [['growl', 'train', 0] as [string, string, number]], 'blue-japan': [['growl', 'level-up', 1] as [string, string, number]] };
    const groups = versionGroupsOf(l, [...table.versionGroups, { slug: 'champions', order: 32, generation: 9 }, { slug: 'blue-japan', order: 2, generation: 1 }]);
    expect(groups.map((g) => g.slug)).toEqual(['champions', 'scarlet-violet', 'red-blue']);
    expect(defaultVersionGroup(l, groups)).toBe('scarlet-violet');
  });

  it('une ligne par niveau pour la montée de niveau, une par attaque ailleurs', () => {
    const list = toLearnset(raw)['scarlet-violet'] ?? [];
    expect(rowsFor(list, 'level-up', table).map((r) => `${r.slug}@${r.level}`)).toEqual(['thunder-shock@1', 'growl@1', 'growl@9']);
    expect(rowsFor(list, 'machine', table).map((r) => r.slug)).toEqual(['thunder']);
    expect(rowsFor(list, 'other', table).map((r) => r.slug)).toEqual(['thunder']);
    expect(rowsFor(list, 'egg', table)).toEqual([]);
  });

  it('trie, valeurs absentes en dernier dans les deux sens', () => {
    const rows = rowsFor(['thunder-shock', 'growl', 'thunder', 'swift'].map((s) => [s, 'machine', 0] as [string, string, number]), 'machine', table);
    expect(sortRows(rows, 'power', 'desc', 'fr').map((r) => r.slug)).toEqual(['thunder', 'swift', 'thunder-shock', 'growl']);
    expect(sortRows(rows, 'power', 'asc', 'fr').map((r) => r.slug)).toEqual(['thunder-shock', 'swift', 'thunder', 'growl']);
    expect(sortRows(rows, 'name', 'asc', 'fr').map((r) => r.slug)).toEqual(['thunder-shock', 'thunder', 'swift', 'growl']);
    expect(sortRows(rows, 'accuracy', 'desc', 'en').map((r) => r.slug)).toEqual(['growl', 'thunder-shock', 'thunder', 'swift']);
  });

  it('repère le bonus de même type', () => {
    expect(isStab(table.moves['thunder'], ['electric'])).toBe(true);
    expect(isStab(table.moves['growl'], ['normal'])).toBe(false);
    expect(isStab(table.moves['swift'], ['electric'])).toBe(false);
    expect(isStab(undefined, ['electric'])).toBe(false);
  });
});
