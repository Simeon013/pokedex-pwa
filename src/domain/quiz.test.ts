import { describe, expect, it } from 'vitest';
import type { IndexEntry } from './models';
import { buildQuestions, CHOICES, DAILY_LENGTH, dailyQuestions, dailyShareText, dailyStreak, editDistance, isCorrectAnswer, msUntilTomorrow, nameHint, normalizeName, quizPool, resultMarks, seededRng } from './quiz';

const entry = (id: number, generation: number, en: string, fr: string, isDefault = true) =>
  ({ id, speciesId: id, slug: en.toLowerCase(), names: { en, fr }, types: ['normal'], stats: [1, 1, 1, 1, 1, 1], generation, isDefault }) as unknown as IndexEntry;

const pool = [
  entry(1, 1, 'Bulbasaur', 'Bulbizarre'),
  entry(4, 1, 'Charmander', 'Salamèche'),
  entry(7, 1, 'Squirtle', 'Carapuce'),
  entry(25, 1, 'Pikachu', 'Pikachu'),
  entry(152, 2, 'Chikorita', 'Germignon'),
  entry(155, 2, 'Cyndaquil', 'Héricendre'),
  entry(10034, 1, 'Charizard', 'Méga-Dracaufeu X', false),
];

describe('quiz', () => {
  it('ne garde que les formes par défaut des générations choisies', () => {
    expect(quizPool(pool, []).map((e) => e.id)).toEqual([1, 4, 7, 25, 152, 155]);
    expect(quizPool(pool, [2]).map((e) => e.id)).toEqual([152, 155]);
  });

  it('questions sans doublon, 4 propositions dont la réponse, même génération d’abord', () => {
    const playable = quizPool(pool, []);
    const questions = buildQuestions(playable, 10, seededRng(42));
    expect(questions).toHaveLength(6);
    expect(new Set(questions.map((q) => q.answer)).size).toBe(6);
    for (const q of questions) {
      expect(q.options).toHaveLength(CHOICES);
      expect(new Set(q.options).size).toBe(CHOICES);
      expect(q.options).toContain(q.answer);
    }
    const kanto = questions.find((q) => q.answer === 1)!;
    // 3 autres Pokémon de 1re génération disponibles : tous proposés.
    expect([...kanto.options].sort((a, b) => a - b)).toEqual([1, 4, 7, 25]);
    // Reproductible avec la même graine.
    expect(buildQuestions(playable, 10, seededRng(42))).toEqual(questions);
  });

  it('normalise les noms', () => {
    expect(normalizeName('Salamèche')).toBe('salameche');
    expect(normalizeName('M. Mime')).toBe('mmime');
    expect(normalizeName('Nidoran♀')).toBe('nidoranf');
    expect(normalizeName('Méga-Dracaufeu')).toBe('megadracaufeu');
  });

  it('distance d’édition', () => {
    expect(editDistance('pikachu', 'pikachu')).toBe(0);
    expect(editDistance('pikachu', 'pikahcu')).toBe(2);
    expect(editDistance('carapuce', 'carapuse')).toBe(1);
    expect(editDistance('a', 'abcdef', 2)).toBe(3);
  });

  it('accepte le nom français ou anglais, sans accent, avec une faute', () => {
    const salameche = pool[1]!;
    expect(isCorrectAnswer('salameche', salameche, 'fr')).toBe(true);
    expect(isCorrectAnswer('  SALAMÈCHE ', salameche, 'fr')).toBe(true);
    expect(isCorrectAnswer('Charmander', salameche, 'fr')).toBe(true);
    expect(isCorrectAnswer('salamech', salameche, 'fr')).toBe(true);
    expect(isCorrectAnswer('salamandre', salameche, 'fr')).toBe(false);
    expect(isCorrectAnswer('', salameche, 'fr')).toBe(false);
    // Pas de tolérance pour les noms courts.
    const mew = entry(151, 1, 'Mew', 'Mew');
    expect(isCorrectAnswer('mewo', mew, 'fr')).toBe(false);
  });

  it('indice : première lettre, tirets et espaces conservés', () => {
    expect(nameHint('Pikachu')).toBe('P _ _ _ _ _ _');
    expect(nameHint('Mr. Mime')).toBe('M _ _   _ _ _ _');
    expect(nameHint('Ho-Oh')).toBe('H _ - _ _');
  });
});

describe('défi du jour', () => {
  const many = Array.from({ length: 40 }, (_, i) => entry(i + 1, 1 + (i % 3), `P${i + 1}`, `Fr${i + 1}`));

  it('identique pour une même date, quel que soit l’ordre de l’index ; différent le lendemain', () => {
    const day = new Date(2026, 11, 23, 9);
    const a = dailyQuestions(many, day);
    expect(a).toHaveLength(DAILY_LENGTH);
    expect(dailyQuestions([...many].reverse(), new Date(2026, 11, 23, 22))).toEqual(a);
    expect(dailyQuestions(many, new Date(2026, 11, 24, 9)).map((q) => q.answer)).not.toEqual(a.map((q) => q.answer));
  });

  it('cases de couleur et texte de partage', () => {
    const marks = resultMarks([{ correct: true, hinted: false }, { correct: true, hinted: true }, { correct: false, hinted: true }]);
    expect(marks).toBe('gyr');
    expect(dailyShareText({ title: 'Défi du 23/12', score: 3, max: 6, marks, url: 'https://x/quiz', pointsLabel: 'points' })).toBe('Défi du 23/12\n3/6 points\n🟩🟨🟥\nhttps://x/quiz');
  });

  it('série de jours et temps restant', () => {
    const played = new Set(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-19']);
    expect(dailyStreak(played, new Date(2026, 11, 23, 12))).toBe(3);
    // Aujourd'hui pas encore joué : la série d'hier compte encore.
    expect(dailyStreak(played, new Date(2026, 11, 24, 12))).toBe(3);
    expect(dailyStreak(played, new Date(2026, 11, 26, 12))).toBe(0);
    expect(msUntilTomorrow(new Date(2026, 11, 23, 23, 30))).toBe(30 * 60_000);
  });
});
