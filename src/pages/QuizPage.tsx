/**
 * Quiz « Quel est ce Pokémon ? » : une silhouette, quatre propositions ou le nom à taper.
 * Réglages (mode, longueur, générations, cri) et records gardés d'une visite à l'autre.
 */
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { PokemonImage } from '@/components/PokemonImage';
import { TypeBadge } from '@/components/TypeBadge';
import { Chip } from '@/components/ui/Chip';
import { displayName } from '@/domain/filters';
import { GENERATIONS } from '@/domain/generations';
import type { IndexEntry } from '@/domain/models';
import { dayKey } from '@/domain/daily';
import { buildQuestions, type QuizMode, DAILY_LENGTH, dailyQuestions, dailyShareText, dailyStreak, isCorrectAnswer, msUntilTomorrow, nameHint, POINTS, QUIZ_LENGTHS, quizPool, resultMarks, type QuizQuestion } from '@/domain/quiz';
import { useHotkey } from '@/hooks/useHotkey';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { formatDexNumber, useLang, useT } from '@/i18n';
import { useIndexStore } from '@/store/pokedexIndex';
import { bestKey, useQuiz } from '@/store/quiz';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const NO_ENTRIES: IndexEntry[] = [];
const CRY_URL = (id: number) => `https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${id}.ogg`;

interface Result {
  answer: number;
  correct: boolean;
  hinted: boolean;
  points: number;
}

type Phase = { kind: 'setup' } | { kind: 'playing'; questions: QuizQuestion[]; daily?: string } | { kind: 'done'; results: Result[]; record: boolean; daily?: string };

function playCry(id: number) {
  try {
    const audio = new Audio(CRY_URL(id));
    audio.volume = 0.5;
    void audio.play().catch(() => undefined);
  } catch {
    // Pas de son disponible : sans importance.
  }
}

/* ---------- Défi du jour ---------- */

const MARK_CLASS: Record<string, string> = { g: 'bg-emerald-500', y: 'bg-amber-400', r: 'bg-red-500' };

/** Cases de couleur d'un résultat (une par question). */
function Marks({ marks }: { marks: string }) {
  const t = useT();
  return (
    <span className="flex gap-1" role="img" aria-label={t('quiz.daily.marksLabel', { right: [...marks].filter((m) => m !== 'r').length, total: marks.length })}>
      {[...marks].map((m, i) => (
        <span key={i} className={`size-4 rounded ${MARK_CLASS[m] ?? 'bg-surface-2'}`} />
      ))}
    </span>
  );
}

function useCountdown(): string {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.ceil(msUntilTomorrow(now) / 60_000);
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

/** Partage du résultat : feuille de partage du système, sinon presse-papiers. */
function ShareButton({ day, score, marks }: { day: string; score: number; marks: string }) {
  const t = useT();
  const lang = useLang();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const date = new Date(`${day}T12:00:00`).toLocaleDateString(lang, { day: 'numeric', month: 'long' });
    const text = dailyShareText({
      title: t('quiz.daily.shareTitle', { date }),
      score,
      max: DAILY_LENGTH * POINTS.clean,
      marks,
      url: new URL(`${import.meta.env.BASE_URL}quiz`, location.origin).href,
      pointsLabel: t('quiz.daily.points'),
    });
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Partage annulé ou presse-papiers refusé : rien à faire.
    }
  };
  return (
    <>
      <button type="button" onClick={() => void share()} className="rounded-2xl bg-accent px-5 py-2.5 font-bold text-accent-fg">
        {t('quiz.daily.share')}
      </button>
      <span role="status" className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
        {copied ? t('quiz.daily.copied') : ''}
      </span>
    </>
  );
}

function DailyCard({ onPlay, disabled }: { onPlay: () => void; disabled: boolean }) {
  const t = useT();
  const daily = useQuiz((s) => s.daily);
  const today = dayKey(new Date());
  const played = daily[today];
  const streak = dailyStreak(new Set(Object.keys(daily)), new Date());
  const countdown = useCountdown();
  return (
    <section aria-labelledby="quiz-daily" className="glass mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl border-2 border-accent/40 p-5 sm:p-6">
      <div className="min-w-0 flex-1 basis-64">
        <h2 id="quiz-daily" className="text-xl font-black">{t('quiz.daily.title')}</h2>
        <p className="mt-0.5 text-sm text-muted">{played ? t('quiz.daily.next', { time: countdown }) : t('quiz.daily.subtitle', { count: DAILY_LENGTH })}</p>
        {streak > 0 && <p className="mt-1 text-sm font-semibold">{streak === 1 ? t('quiz.daily.streakOne') : t('quiz.daily.streak', { count: streak })}</p>}
      </div>
      {played ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-lg font-black tabular-nums">{t('quiz.final', { score: played.score, max: DAILY_LENGTH * POINTS.clean })}</span>
          <Marks marks={played.marks} />
          <ShareButton day={today} score={played.score} marks={played.marks} />
        </div>
      ) : (
        <button type="button" onClick={onPlay} disabled={disabled} className="rounded-2xl bg-accent px-6 py-3 font-bold text-accent-fg shadow-lg transition-transform hover:-translate-y-0.5 disabled:opacity-50">
          {t('quiz.daily.play')}
        </button>
      )}
    </section>
  );
}

/* ---------- Réglages ---------- */

function Setup({ poolSize, onStart }: { poolSize: number; onStart: () => void }) {
  const t = useT();
  const q = useQuiz();
  const best = q.best[bestKey(q.mode, q.length)];
  return (
    <section aria-labelledby="quiz-setup" className="glass mt-6 grid gap-5 rounded-3xl p-5 sm:p-6">
      <h2 id="quiz-setup" className="sr-only">
        {t('quiz.setup')}
      </h2>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-muted">{t('quiz.mode')}</legend>
        <div className="flex flex-wrap gap-2">
          <Chip selected={q.mode === 'choices'} onClick={() => q.setMode('choices')}>
            {t('quiz.modeChoices')}
          </Chip>
          <Chip selected={q.mode === 'typing'} onClick={() => q.setMode('typing')}>
            {t('quiz.modeTyping')}
          </Chip>
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-muted">{t('quiz.length')}</legend>
        <div className="flex flex-wrap gap-2">
          {QUIZ_LENGTHS.map((n) => (
            <Chip key={n} selected={q.length === n} onClick={() => q.setLength(n)}>
              {t('quiz.questions', { n })}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-muted">
          {t('filters.generations')} <span className="font-normal">· {q.generations.length ? t('quiz.poolSize', { n: poolSize }) : t('quiz.allGenerations', { n: poolSize })}</span>
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {GENERATIONS.map((g) => (
            <Chip key={g.id} selected={q.generations.includes(g.id)} onClick={() => q.toggleGeneration(g.id)}  className="min-w-11 justify-center font-mono">
<span aria-hidden>{g.roman}</span>
<span className="sr-only">{t('filters.generation', { n: g.id })}</span>
</Chip>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={q.cry} onChange={(e) => q.setCry(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
        {t('quiz.cry')}
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={onStart} disabled={poolSize < 4} className="rounded-2xl bg-accent px-6 py-3 font-bold text-accent-fg shadow-lg transition-transform hover:-translate-y-0.5 disabled:opacity-50">
          {t('quiz.start')}
        </button>
        {best !== undefined && <p className="text-sm text-muted">{t('quiz.best', { score: best, max: q.length * POINTS.clean })}</p>}
      </div>
    </section>
  );
}

/* ---------- Partie ---------- */

function Game({ questions, byId, onDone, fixedMode }: { questions: QuizQuestion[]; byId: Map<number, IndexEntry>; onDone: (results: Result[]) => void; fixedMode?: QuizMode }) {
  const t = useT();
  const lang = useLang();
  const reduced = useReducedMotion();
  const storedMode = useQuiz((s) => s.mode);
  const mode = fixedMode ?? storedMode;
  const cry = useQuiz((s) => s.cry);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [hinted, setHinted] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const nextRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const question = questions[index]!;
  const entry = byId.get(question.answer);
  const result = results[index];
  const revealed = !!result;
  const score = results.reduce((s, r) => s + r.points, 0);
  let streak = 0;
  for (let i = results.length - 1; i >= 0 && results[i]!.correct; i--) streak++;
  const name = entry ? displayName(entry, lang) : '';

  useEffect(() => {
    if (revealed) {
      nextRef.current?.focus();
      if (cry) playCry(question.answer);
    } else if (mode === 'typing') inputRef.current?.focus();
  }, [revealed, index, mode]);

  const answer = (correct: boolean) => {
    if (revealed) return;
    setResults((r) => [...r, { answer: question.answer, correct, hinted, points: correct ? (hinted ? POINTS.hinted : POINTS.clean) : 0 }]);
  };
  const next = () => {
    if (!revealed) return;
    if (index + 1 >= questions.length) return onDone(results);
    setIndex((i) => i + 1);
    setHinted(false);
    setPicked(null);
    setTyped('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (entry && typed.trim()) answer(isCorrectAnswer(typed, entry, lang));
  };

  // Raccourcis : 1-4 pour choisir (hors champ de saisie), Entrée pour la suite.
  // Un seul écouteur pour toute la partie : il lit l'état courant par une référence, pour ne
  // perdre aucune touche entre deux questions.
  const onDigit = useRef<(e: KeyboardEvent) => void>(() => undefined);
  onDigit.current = (e) => {
    const id = question.options[Number(e.key) - 1];
    if (mode !== 'choices' || revealed || !/^[1-4]$/.test(e.key) || id === undefined) return;
    setPicked(id);
    answer(id === question.answer);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.defaultPrevented) onDigit.current(e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useHotkey('Enter', next, { enabled: revealed });

  const nextEntry = byId.get(questions[index + 1]?.answer ?? -1);

  return (
    <section aria-labelledby="quiz-question" className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm font-semibold">
        <h2 id="quiz-question">{t('quiz.progress', { n: index + 1, total: questions.length })}</h2>
        <div className="flex items-center gap-3">
          {streak >= 2 && <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-amber-800 dark:text-amber-200">{t('quiz.streak', { n: streak })}</span>}
          <span>{t('quiz.score', { n: score })}</span>
        </div>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${((index + (revealed ? 1 : 0)) / questions.length) * 100}%` }} />
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
        {/* Scène : fond clair dans les deux thèmes, pour que la silhouette noire ressorte. */}
        <div className="relative grid aspect-square max-h-[min(60vh,28rem)] w-full place-items-center justify-self-center overflow-hidden rounded-[2rem] bg-[radial-gradient(circle_at_50%_45%,#ffffff_0%,#dbeafe_45%,#93c5fd_100%)] shadow-inner">
          <div aria-hidden className={`absolute inset-0 bg-[repeating-conic-gradient(from_0deg,#ffffff55_0deg_8deg,transparent_8deg_16deg)] ${reduced ? '' : 'animate-[spin_60s_linear_infinite]'}`} />
          <PokemonImage
            key={question.answer}
            id={question.answer}
            alt={revealed ? name : t('quiz.mystery')}
            size={360}
            priority
            className={`relative size-[78%] object-contain drop-shadow-[0_12px_18px_rgb(0_0_0/0.25)] ${reduced ? '' : 'transition-[filter,transform] duration-700'} ${revealed ? 'scale-105' : ''}`}
            style={{ filter: revealed ? 'none' : 'brightness(0)' }}
          />
          {nextEntry && <PokemonImage id={nextEntry.id} alt="" size={360} className="hidden" />}
        </div>

        <div className="grid content-start gap-4">
          {!revealed && (
            <div className="flex flex-wrap items-center gap-2">
              {hinted && entry ? (
                <>
                  {entry.types.map((type) => (
                    <TypeBadge key={type} type={type} />
                  ))}
                  <span className="font-mono text-lg font-bold tracking-wider" aria-label={t('quiz.hintLabel', { letter: name.charAt(0), n: name.length })}>
                    {nameHint(name)}
                  </span>
                </>
              ) : (
                <button type="button" onClick={() => setHinted(true)} className="rounded-xl border border-line bg-surface px-3 py-1.5 text-sm font-bold hover:bg-surface-2">
                  {t('quiz.hint')}
                </button>
              )}
            </div>
          )}

          {mode === 'choices' ? (
            <div role="group" aria-label={t('quiz.choicesLabel')} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {question.options.map((id, i) => {
                const e = byId.get(id);
                const isAnswer = id === question.answer;
                const state = !revealed ? 'border-line bg-surface' : isAnswer ? 'border-emerald-500 bg-emerald-500/20' : id === picked ? 'border-red-500 bg-red-500/15' : 'border-line bg-surface opacity-50';
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={revealed}
                    onClick={() => {
                      setPicked(id);
                      answer(isAnswer);
                    }}
                    className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left font-bold transition-colors enabled:hover:bg-surface-2 ${state}`}
                  >
                    <kbd className="grid size-6 shrink-0 place-items-center rounded-md bg-surface-2 font-mono text-xs text-muted" aria-hidden>
                      {i + 1}
                    </kbd>
                    {e ? displayName(e, lang) : id}
                  </button>
                );
              })}
            </div>
          ) : (
            <form onSubmit={submit} className="grid gap-2">
              <label htmlFor={inputId} className="text-sm font-semibold text-muted">
                {t('quiz.typeLabel')}
              </label>
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  id={inputId}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  disabled={revealed}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 text-lg font-semibold outline-none focus:border-accent disabled:opacity-60"
                />
                <button type="submit" disabled={revealed || !typed.trim()} className="rounded-2xl bg-accent px-5 font-bold text-accent-fg disabled:opacity-50">
                  {t('quiz.submit')}
                </button>
              </div>
              {!revealed && (
                <button type="button" onClick={() => answer(false)} className="justify-self-start text-sm font-semibold text-muted hover:text-fg">
                  {t('quiz.skip')}
                </button>
              )}
            </form>
          )}

          <div role="status" aria-live="polite" className="min-h-[1lh]">
            {result && (
              <p className={`text-xl font-black ${result.correct ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>
                {result.correct ? t('quiz.right', { name, points: result.points }) : t('quiz.wrong', { name })}
              </p>
            )}
          </div>
          {revealed && (
            <button ref={nextRef} type="button" onClick={next} className="justify-self-start rounded-2xl bg-fg px-6 py-3 font-bold text-bg">
              {index + 1 >= questions.length ? t('quiz.seeResults') : t('quiz.next')}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- Résultats ---------- */

function Done({ results, record, byId, onReplay, onSetup, daily }: { results: Result[]; record: boolean; byId: Map<number, IndexEntry>; onReplay: () => void; onSetup: () => void; daily?: string }) {
  const t = useT();
  const lang = useLang();
  const score = results.reduce((s, r) => s + r.points, 0);
  const max = results.length * POINTS.clean;
  const correct = results.filter((r) => r.correct).length;
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <section aria-labelledby="quiz-done" className="glass mt-6 rounded-3xl p-5 sm:p-6">
      {daily && <p className="text-sm font-bold tracking-wide text-accent-text uppercase">{t('quiz.daily.title')}</p>}
      <h2 id="quiz-done" ref={ref} tabIndex={-1} className="text-2xl font-black outline-none">
        {t('quiz.final', { score, max })}
      </h2>
      <p className="mt-1 text-muted">
        {t('quiz.finalDetail', { correct, total: results.length, hints: results.filter((r) => r.hinted).length })}
        {record && <strong className="ml-2 text-amber-700 dark:text-amber-300">{t('quiz.newRecord')}</strong>}
      </p>
      {daily ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Marks marks={resultMarks(results)} />
          <ShareButton day={daily} score={score} marks={resultMarks(results)} />
          <button type="button" onClick={onSetup} className="rounded-2xl border border-line px-5 py-2.5 font-bold hover:bg-surface-2">
            {t('quiz.daily.free')}
          </button>
        </div>
      ) : (
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={onReplay} className="rounded-2xl bg-accent px-5 py-2.5 font-bold text-accent-fg">
          {t('quiz.replay')}
        </button>
        <button type="button" onClick={onSetup} className="rounded-2xl border border-line px-5 py-2.5 font-bold hover:bg-surface-2">
          {t('quiz.changeSettings')}
        </button>
      </div>
      )}
      <ul className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {results.map((r, i) => {
          const e = byId.get(r.answer);
          const name = e ? displayName(e, lang) : String(r.answer);
          return (
            <li key={`${r.answer}-${i}`}>
              <Link to={`/pokemon/${r.answer}`} className={`flex items-center gap-2 rounded-2xl border p-2 hover:bg-surface-2 ${r.correct ? 'border-emerald-500/40' : 'border-red-500/40'}`}>
                <PokemonImage id={r.answer} alt="" size={48} className="size-12 shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">{name}</span>
                  <span className={`text-xs font-semibold ${r.correct ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>
                    {r.correct ? t('quiz.resultRight', { points: r.points }) : t('quiz.resultWrong')} · {e ? formatDexNumber(e.speciesId) : ''}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function QuizPage() {
  const t = useT();
  useDocumentTitle(t('quiz.title'));
  const entries = useIndexStore((s) => s.index?.entries ?? NO_ENTRIES);
  const byId = useIndexStore((s) => s.byId);
  const generations = useQuiz((s) => s.generations);
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' });
  const pool = useMemo(() => quizPool(entries, generations), [entries, generations]);

  const start = () => {
    const { length } = useQuiz.getState();
    setPhase({ kind: 'playing', questions: buildQuestions(pool, length, Math.random) });
  };
  const startDaily = () => {
    const now = new Date();
    setPhase({ kind: 'playing', questions: dailyQuestions(entries, now), daily: dayKey(now) });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-16 sm:px-6">
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{t('quiz.title')}</h1>
      <p className="mt-1 text-muted">{t('quiz.subtitle')}</p>
      {phase.kind === 'setup' && (
        <>
          <DailyCard onPlay={startDaily} disabled={entries.length < 4} />
          <Setup poolSize={pool.length} onStart={start} />
        </>
      )}
      {phase.kind === 'playing' && (
        <Game
          key={(phase.daily ?? '') + phase.questions.map((q) => q.answer).join(',')}
          questions={phase.questions}
          byId={byId}
          fixedMode={phase.daily ? 'choices' : undefined}
          onDone={(results) => {
            if (phase.daily) {
              // Le défi est le même pour tous : seul le premier essai du jour compte.
              useQuiz.getState().saveDaily(phase.daily, results.reduce((s, r) => s + r.points, 0), resultMarks(results));
              setPhase({ kind: 'done', results, record: false, daily: phase.daily });
              return;
            }
            const { mode, length, record } = useQuiz.getState();
            // Record seulement pour une partie complète de la longueur choisie.
            const isRecord = results.length === length && record(bestKey(mode, length), results.reduce((s, r) => s + r.points, 0));
            setPhase({ kind: 'done', results, record: isRecord });
          }}
        />
      )}
      {phase.kind === 'done' && <Done results={phase.results} record={phase.record} daily={phase.daily} byId={byId} onReplay={start} onSetup={() => setPhase({ kind: 'setup' })} />}
    </div>
  );
}
