/** Réglages du quiz et meilleurs scores (IndexedDB). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { QuizLength, QuizMode } from '@/domain/quiz';
import { persistentStorage } from './storage';

export interface QuizState {
  mode: QuizMode;
  length: QuizLength;
  /** Générations jouées (vide = toutes). */
  generations: number[];
  /** Jouer le cri à la révélation. */
  cry: boolean;
  /** Meilleur score par « mode-longueur ». */
  best: Record<string, number>;
  /** Défis du jour joués : date locale (AAAA-MM-JJ) → score et cases (voir resultMarks). */
  daily: Record<string, { score: number; marks: string }>;
  setMode: (mode: QuizMode) => void;
  setLength: (length: QuizLength) => void;
  toggleGeneration: (g: number) => void;
  setCry: (cry: boolean) => void;
  /** Enregistre un score ; vrai si c'est un nouveau record. */
  record: (key: string, score: number) => boolean;
  /** Enregistre le défi d'un jour (le premier essai seulement compte). */
  saveDaily: (day: string, score: number, marks: string) => void;
}

export const bestKey = (mode: QuizMode, length: QuizLength) => `${mode}-${length}`;

export const useQuiz = create<QuizState>()(
  persist(
    (set, get) => ({
      mode: 'choices',
      length: 10,
      generations: [],
      cry: true,
      best: {},
      daily: {},
      setMode: (mode) => set({ mode }),
      setLength: (length) => set({ length }),
      toggleGeneration: (g) =>
        set((s) => ({ generations: s.generations.includes(g) ? s.generations.filter((x) => x !== g) : [...s.generations, g].sort((a, b) => a - b) })),
      setCry: (cry) => set({ cry }),
      record: (key, score) => {
        if (score <= (get().best[key] ?? 0)) return false;
        set((s) => ({ best: { ...s.best, [key]: score } }));
        return true;
      },
      saveDaily: (day, score, marks) =>
        set((s) => {
          if (s.daily[day]) return s;
          // 120 derniers jours gardés.
          const kept = Object.entries(s.daily).sort(([a], [b]) => b.localeCompare(a)).slice(0, 119);
          return { daily: { ...Object.fromEntries(kept), [day]: { score, marks } } };
        }),
    }),
    { name: 'quiz', storage: persistentStorage, version: 1, merge: (persisted, current) => ({ ...current, ...(persisted as Partial<QuizState>), daily: (persisted as Partial<QuizState>)?.daily ?? {} }) },
  ),
);
