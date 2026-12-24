import { describe, expect, it } from 'vitest';
import { BackupError, backupFileName, buildBackup, parseBackup } from './backup';

const collection = JSON.stringify({ state: { favorites: [25], seen: [1, 4, 25], caught: [1, 25], shinyFound: [] }, version: 1 });
const teams = JSON.stringify({ state: { teams: [{ id: 'a', name: 'A', members: [] }], activeId: 'a' }, version: 1 });
const quiz = JSON.stringify({ state: { best: { 'choices-10': 14 }, daily: { '2026-12-23': { score: 6, marks: 'gr' } } }, version: 1 });

describe('sauvegarde', () => {
  it('aller-retour : export puis relecture, résumé', () => {
    const file = buildBackup({ collection, teams, quiz, settings: null }, new Date('2026-12-24T10:00:00Z'));
    expect(Object.keys(file.stores)).toEqual(['collection', 'teams', 'quiz']);
    const { file: back, summary } = parseBackup(JSON.stringify(file));
    expect(back.stores).toEqual(file.stores);
    expect(summary).toMatchObject({ caught: 2, seen: 3, favorites: 1, shinyFound: 0, teams: 1, dailyDays: 1, hasSettings: false });
    expect(summary.exportedAt.toISOString()).toBe('2026-12-24T10:00:00.000Z');
  });

  it('stores illisibles ignorés à l’export, clés inconnues ignorées à l’import', () => {
    expect(buildBackup({ collection: '{oups', teams: '"texte"' }, new Date()).stores).toEqual({});
    const { file } = parseBackup(JSON.stringify({ app: 'pokedex-pwa', format: 1, exportedAt: 'x', stores: { teams: JSON.parse(teams), autre: { state: {}, version: 1 } } }));
    expect(Object.keys(file.stores)).toEqual(['teams']);
  });

  it('refuse ce qui n’est pas une sauvegarde', () => {
    const reason = (text: string) => {
      try {
        parseBackup(text);
        return 'ok';
      } catch (e) {
        return e instanceof BackupError ? e.reason : 'autre';
      }
    };
    expect(reason('pas du json')).toBe('json');
    expect(reason('{"app":"autre","format":1,"stores":{}}')).toBe('format');
    expect(reason('{"app":"pokedex-pwa","format":2,"stores":{}}')).toBe('format');
    expect(reason('{"app":"pokedex-pwa","format":1,"stores":{"teams":{"state":[],"version":1}}}')).toBe('format');
    expect(reason('{"app":"pokedex-pwa","format":1,"stores":{}}')).toBe('empty');
    expect(backupFileName(new Date(2026, 11, 4))).toBe('pokedex-sauvegarde-2026-12-04.json');
  });
});
