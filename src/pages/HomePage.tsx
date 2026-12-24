/**
 * Accueil : Pokémon du jour (identique pour tout le monde un jour donné), raccourcis vers les
 * autres pages avec un aperçu de la collection.
 */
import { m, useMotionValue, useSpring, useTransform } from 'framer-motion';
import type { PointerEvent, ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { loadPokemonDetail } from '@/api/queries';
import { PokemonImage } from '@/components/PokemonImage';
import { TeamIcon } from '@/components/team/TeamIcon';
import { ProgressRing } from '@/components/ProgressRing';
import { Sparkles } from '@/components/Sparkles';
import { TypeBadge } from '@/components/TypeBadge';
import { collectionProgress, ratio } from '@/domain/collection';
import { dailySpeciesId, NATIONAL_DEX_COUNT } from '@/domain/daily';
import { displayName } from '@/domain/filters';
import type { PokemonDetail } from '@/domain/models';
import { TYPE_COLORS } from '@/domain/typeChart';
import { enterFullscreen } from '@/hooks/useFullscreen';
import { PresentIcon } from '@/components/ui/Icons';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useResource } from '@/hooks/useResource';
import { formatDexNumber, formatNumber, useLang, useT } from '@/i18n';
import { useCollectionSets } from '@/store/collection';
import { useIndexStore } from '@/store/pokedexIndex';
import { useSettings } from '@/store/settings';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

function Tile({ to, title, text, children, delay }: { to: string; title: string; text: string; children?: ReactNode; delay: number }) {
  const reduced = useReducedMotion();
  return (
    <m.div initial={reduced ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.4 }}>
      <Link to={to} className="glass group flex h-full items-center gap-4 rounded-3xl p-5 transition-colors hover:bg-surface-2">
        {children}
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <p className="mt-0.5 text-sm text-muted">{text}</p>
        </div>
        <span aria-hidden className="ml-auto text-xl text-muted transition-transform group-hover:translate-x-1">
          →
        </span>
      </Link>
    </m.div>
  );
}

export default function HomePage() {
  const t = useT();
  useDocumentTitle(null);
  const lang = useLang();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const shiny = useSettings((s) => s.shiny);
  const species = useIndexStore((s) => s.species);
  const sets = useCollectionSets();

  // Le numéro du jour ne dépend que de la date et du nombre d'espèces : l'image démarre sans attendre l'index.
  const dailyId = dailySpeciesId(new Date(), species.length || NATIONAL_DEX_COUNT);
  const entry = species.find((e) => e.speciesId === dailyId);
  const detail = useResource<PokemonDetail>(entry ? `detail:${entry.id}` : null, (o) => loadPokemonDetail(entry!.id, o));
  const d = detail.data;
  const flavor = d ? (d.flavorTexts.findLast((f) => f.lang === lang) ?? d.flavorTexts.findLast((f) => f.lang === 'en')) : undefined;
  const color = TYPE_COLORS[entry?.types[0] ?? 'normal'];
  const { overall } = collectionProgress(species, sets);

  // Légère inclinaison qui suit la souris.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rx = useSpring(useTransform(py, [-0.5, 0.5], [8, -8]), { stiffness: 140, damping: 18 });
  const ry = useSpring(useTransform(px, [-0.5, 0.5], [-10, 10]), { stiffness: 140, damping: 18 });
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };

  const random = () => {
    if (!species.length) return;
    const pick = species[Math.floor(Math.random() * species.length)]!;
    void navigate(`/pokemon/${pick.id}`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-16 sm:px-6">
      <p className="mb-3 text-sm font-semibold text-muted">{t('home.greeting')}</p>
      <section
        aria-labelledby="daily-title"
        className="glass relative overflow-hidden rounded-[2rem] p-6 sm:p-10"
        style={{ backgroundImage: `radial-gradient(40rem 26rem at 75% 40%, color-mix(in oklab, ${color.glow} 40%, transparent), transparent 70%)` }}
      >
        <div className="grid items-center gap-6 md:grid-cols-[1.1fr_1fr]">
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-widest text-muted uppercase">{t('home.daily')}</p>
            {entry ? (
              <>
                <p className="mt-3 font-mono text-sm font-semibold text-muted">{formatDexNumber(entry.speciesId)}</p>
                <h1 id="daily-title" className="text-5xl font-black tracking-tight sm:text-6xl">
                  {displayName(entry, lang)}
                </h1>
                <p className="mt-1 text-muted">{d ? (d.genera[lang] ?? d.genera.en) : ' '}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {entry.types.map((type) => (
                    <TypeBadge key={type} type={type} size="md" />
                  ))}
                </div>
                <p className="mt-5 min-h-[4.5lh] max-w-prose text-pretty text-fg/85">{flavor?.text ?? ' '}</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link to={`/pokemon/${entry.id}`} className="rounded-2xl bg-accent px-5 py-3 font-bold text-accent-fg shadow-lg transition-transform hover:-translate-y-0.5">
                    {t('home.open')}
                  </Link>
                  <button type="button" onClick={random} aria-label={t('home.randomLabel')} className="rounded-2xl border border-line bg-surface px-5 py-3 font-bold hover:bg-surface-2">
                    🎲 {t('home.random')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      enterFullscreen();
                      navigate(`/present/${entry.id}`);
                    }}
                    title={t('present.openHint')}
                    className="inline-flex items-center gap-2 rounded-2xl border border-line bg-surface px-5 py-3 font-bold hover:bg-surface-2"
                  >
                    <PresentIcon className="size-5" />
                    {t('present.open')}
                  </button>
                </div>
              </>
            ) : (
              <div className="mt-4 space-y-3" aria-busy>
                <div className="shimmer h-12 w-64 rounded-xl" />
                <div className="shimmer h-4 w-40 rounded" />
                <div className="shimmer h-20 w-full rounded-xl" />
                <div className="shimmer h-12 w-72 rounded-2xl" />
              </div>
            )}
          </div>

          <div onPointerMove={onMove} onPointerLeave={() => (px.set(0), py.set(0))} className="relative order-first mx-auto grid size-[min(360px,76vw)] place-items-center [perspective:900px] md:order-none">
            <div aria-hidden className="absolute inset-[12%] rounded-full blur-2xl" style={{ background: `radial-gradient(circle, ${color.glow} 0%, transparent 70%)`, opacity: 0.7 }} />
            <m.div
              className="relative size-full"
              style={reduced ? undefined : { rotateX: rx, rotateY: ry }}
              animate={reduced ? undefined : { y: [0, -10, 0] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
            >
              <PokemonImage id={dailyId} alt={entry ? displayName(entry, lang) : ''} shiny={shiny} size={360} priority className="size-full drop-shadow-[0_24px_30px_rgb(0_0_0_/_0.4)]" />
            </m.div>
            <Sparkles active={shiny} burstKey={0} />
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Tile to="/pokedex" title={t('home.exploreTitle')} text={t('home.exploreText', { count: formatNumber(species.length || 1025, lang) })} delay={0.05}>
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent">
            <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h6m6 0h6" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
        </Tile>
        <Tile to="/collection" title={t('nav.collection')} text={t('home.collectionText', { value: formatNumber(overall.seen, lang), total: formatNumber(overall.total, lang) })} delay={0.1}>
          <ProgressRing value={ratio(overall.seen, overall.total)} size={64} stroke={7} color="#22c55e" label={t('collection.progress', { value: overall.seen, total: overall.total })}>
            <span className="text-xs font-bold">{Math.round(ratio(overall.seen, overall.total) * 100)}%</span>
          </ProgressRing>
        </Tile>
        <Tile to="/compare" title={t('nav.compare')} text={t('home.compareText')} delay={0.15}>
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-sky-500/15 text-sky-500">
            <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <path d="M12 3l9 5v8l-9 5-9-5V8z" />
              <path d="M12 8l4 2.5v3.5L12 16.5 8 14v-3.5z" />
            </svg>
          </div>
        </Tile>
        <Tile to="/team" title={t('nav.team')} text={t('home.teamText')} delay={0.16}>
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <TeamIcon className="size-8" />
          </div>
        </Tile>
        <Tile to="/quiz" title={t('nav.quiz')} text={t('home.quizText')} delay={0.18}>
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
              <path d="M9.1 9a3 3 0 1 1 4.2 2.7c-.8.4-1.3 1.2-1.3 2.1V15M12 18.5v.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z" />
            </svg>
          </div>
        </Tile>
        <Tile to="/damage" title={t('damage.title')} text={t('home.damageText')} delay={0.19}>
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-orange-500/15 text-orange-600 dark:text-orange-400">
            <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
            </svg>
          </div>
        </Tile>
        <Tile to="/settings" title={t('nav.settings')} text={t('home.settingsText')} delay={0.2}>
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-fg/10 text-fg">
            <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
            </svg>
          </div>
        </Tile>
      </div>
      <p className="mt-6 hidden text-center text-sm text-muted sm:block">{t('home.searchHint')}</p>
    </div>
  );
}
