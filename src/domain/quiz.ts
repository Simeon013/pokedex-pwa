/**
 * Quiz « Quel est ce Pokémon ? » : silhouette à deviner, choix multiple ou saisie libre.
 * Fonctions pures, hasard injectable (tests reproductibles).
 */
import type { IndexEntry, Lang } from './models';

export type QuizMode = 'choices' | 'typing';
export const QUIZ_LENGTHS = [10, 20] as const;
export type QuizLength = (typeof QUIZ_LENGTHS)[number];
export const CHOICES = 4;

/** Points : 2 sans indice, 1 avec indice, 0 si raté. */
export const POINTS = { clean: 2, hinted: 1 } as const;

export interface QuizQuestion {
  /** Pokémon à deviner (identifiant /pokemon/{id}). */
  answer: number;
  /** Propositions (mode choix multiple), dont la réponse, dans un ordre aléatoire. */
  options: number[];
}

export type Rng = () => number;

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Espèces jouables : formes par défaut des générations choisies (toutes si aucune). */
export function quizPool(entries: readonly IndexEntry[], generations: readonly number[]): IndexEntry[] {
  return entries.filter((e) => e.isDefault && (generations.length === 0 || generations.includes(e.generation)));
}

/**
 * Questions sans doublon. Les fausses propositions viennent de préférence de la même
 * génération que la réponse (plus difficile que des Pokémon sans rapport).
 */
export function buildQuestions(pool: readonly IndexEntry[], count: number, rng: Rng): QuizQuestion[] {
  const answers = shuffle(pool, rng).slice(0, Math.min(count, pool.length));
  return answers.map((answer) => {
    const sameGen = pool.filter((e) => e.id !== answer.id && e.generation === answer.generation);
    const others = pool.filter((e) => e.id !== answer.id && e.generation !== answer.generation);
    const decoys = [...shuffle(sameGen, rng), ...shuffle(others, rng)].slice(0, CHOICES - 1);
    return { answer: answer.id, options: shuffle([answer.id, ...decoys.map((d) => d.id)], rng) };
  });
}

/** Minuscules, sans accents ni ponctuation : « M. Mime » → « mmime », « Nidoran♀ » → « nidoranf ». */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/♀/g, 'f')
    .replace(/♂/g, 'm')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/[^a-z0-9]/g, '');
}

/** Distance d'édition (Levenshtein), arrêtée tôt au-delà de `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}

/**
 * Réponse saisie acceptée : nom dans la langue de l'interface ou en anglais, sans tenir compte
 * des accents ni de la casse, avec une faute de frappe tolérée à partir de 5 lettres.
 */
export function isCorrectAnswer(input: string, entry: IndexEntry, lang: Lang): boolean {
  const guess = normalizeName(input);
  if (!guess) return false;
  const names = [entry.names[lang], entry.names.en].filter((n): n is string => !!n).map(normalizeName);
  return names.some((n) => n === guess || (n.length >= 5 && editDistance(n, guess, 1) <= 1));
}

/** Indice : première lettre puis tirets (« P _ _ _ _ _ _ »), espaces et tirets conservés. */
export function nameHint(name: string): string {
  return [...name].map((c, i) => (i === 0 || /[\s-]/.test(c) ? c : '_')).join(' ');
}
