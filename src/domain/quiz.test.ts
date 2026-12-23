import { describe, expect, it } from 'vitest';
import type { IndexEntry } from './models';
import { buildQuestions, CHOICES, editDistance, isCorrectAnswer, nameHint, normalizeName, quizPool, seededRng } from './quiz';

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
