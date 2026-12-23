/**
 * Mode présentation : un Pokémon à la fois, en grand, par-dessus toute l'interface.
 * Lecture automatique (8 s), flèches / balayage, plein écran, cri, shiny.
 * Les commandes s'effacent après 3 s d'inactivité de la souris.
 * La navigation remplace l'entrée d'historique : « Retour » quitte la présentation.
 */
import { AnimatePresence, m } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { loadPokemonDetail, prefetchDetails } from '@/api/queries';
import { statColor } from '@/components/detail/StatBars';
import { PokemonImage } from '@/components/PokemonImage';
import { Sparkles, SparkleIcon } from '@/components/Sparkles';
import { TypeBadge } from '@/components/TypeBadge';
import { ChevronIcon, CloseIcon, ExpandIcon, PauseIcon, PlayIcon, ShrinkIcon, SpeakerIcon } from '@/components/ui/Icons';
import { displayName } from '@/domain/filters';
import { STAT_KEYS, type IndexEntry, type PokemonDetail } from '@/domain/models';
import { TYPE_COLORS } from '@/domain/typeChart';
import { exitFullscreen, useFullscreen } from '@/hooks/useFullscreen';
import { useHotkey } from '@/hooks/useHotkey';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useResource } from '@/hooks/useResource';
import { useSwipe } from '@/hooks/useSwipe';
import { formatDexNumber, formatNumber, useLang, useT } from '@/i18n';
import { useIndexStore } from '@/store/pokedexIndex';
import { useSettings } from '@/store/settings';

export const SLIDE_MS = 8000;
const IDLE_MS = 3000;

function ControlButton({ label, onClick, children, pressed }: { label: string; onClick: () => void; children: React.ReactNode; pressed?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className="grid size-12 place-items-center rounded-full bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white aria-pressed:bg-white aria-pressed:text-black"
    >
      {children}
    </button>
  );
}

export default function PresentPage() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  // Numéro lu dans l'URL courante, pas dans les paramètres de route : la page reste montée d'un
  // Pokémon à l'autre et ses paramètres passent par le contenu figé des transitions (en retard d'un cran).
  const { pathname } = useLocation();
  const id = Number(/\/present\/(\d+)/.exec(pathname)?.[1]);
  const entry = useIndexStore((s) => s.byId.get(id));
  const species = useIndexStore((s) => s.species);
  const shiny = useSettings((s) => s.shiny);
  const toggleShiny = useSettings((s) => s.toggleShiny);
  const fullscreen = useFullscreen();
  const detail = useResource<PokemonDetail>(Number.isInteger(id) && id > 0 ? `detail:${id}` : null, (o) => loadPokemonDetail(id, o));
  const d = detail.data;

  const [playing, setPlaying] = useState(!reduced);
  const [dir, setDir] = useState(1);
  const [idle, setIdle] = useState(false);

  const neighbors = useCallback(
    (current: number) => {
      const speciesId = species.find((e) => e.id === current)?.speciesId ?? current;
      const i = species.findIndex((e) => e.speciesId === speciesId);
      return {
        prev: i > 0 ? species[i - 1] : species[species.length - 1],
        next: i >= 0 && i < species.length - 1 ? species[i + 1] : species[0],
      };
    },
    [species],
  );
  const { prev, next } = useMemo(() => neighbors(id), [neighbors, id]);

  // Les actions partent du Pokémon de l'URL au moment du geste : le routeur met l'URL à jour
  // tout de suite mais rend le nouvel état un peu plus tard (transition) ; deux touches rapides
  // ne doivent pas partir du même Pokémon.
  const liveId = () => Number(/\/present\/(\d+)/.exec(window.location.pathname)?.[1]) || id;
  const go = useCallback(
    (direction: 1 | -1) => {
      const n = neighbors(liveId());
      const target = direction === 1 ? n.next : n.prev;
      if (!target) return;
      setDir(direction);
      navigate(`/present/${target.id}`, { replace: true });
    },
    [navigate, neighbors],
  );
  const goPrev = () => go(-1);
  const goNext = useCallback(() => go(1), [go]);
  const close = () => {
    exitFullscreen();
    navigate(`/pokemon/${liveId()}`, { replace: true });
  };

  // Lecture automatique : redémarre à chaque Pokémon ; suspendue quand l'onglet est caché.
  const [progressKey, setProgressKey] = useState(0);
  useEffect(() => {
    if (!playing) return;
    setProgressKey((k) => k + 1);
    const timer = setTimeout(() => !document.hidden && goNext(), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [playing, id, goNext]);

  // Précharge le suivant (fiche + image) pour un enchaînement sans attente.
  useEffect(() => {
    if (detail.status !== 'ready' || !next) return;
    const timer = setTimeout(() => prefetchDetails([next, prev].filter((e): e is IndexEntry => !!e)), 300);
    return () => clearTimeout(timer);
  }, [detail.status, next, prev]);

  // Commandes masquées après inactivité (curseur aussi).
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setIdle(true), IDLE_MS);
  }, []);
  useEffect(() => {
    wake();
    window.addEventListener('pointermove', wake);
    window.addEventListener('keydown', wake);
    return () => {
      clearTimeout(idleTimer.current);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [wake]);

  // Pas de défilement de la page en dessous.
  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      html.style.overflow = before;
    };
  }, []);

  const audio = useRef<HTMLAudioElement | null>(null);
  const playCry = () => {
    const url = d?.cries.latest ?? d?.cries.legacy;
    if (!url) return;
    audio.current?.pause();
    audio.current = new Audio(url);
    audio.current.volume = 0.5;
    void audio.current.play().catch(() => undefined);
  };
  useEffect(() => () => audio.current?.pause(), []);

  const onKey = (fn: () => void) => (e: KeyboardEvent) => {
    e.preventDefault();
    fn();
  };
  useHotkey('ArrowLeft', onKey(goPrev));
  useHotkey('ArrowRight', onKey(goNext));
  useHotkey(' ', onKey(() => setPlaying((p) => !p)));
  useHotkey('f', onKey(fullscreen.toggle));
  useHotkey('c', onKey(playCry));
  useHotkey('Escape', onKey(close));
  const swipeRef = useSwipe<HTMLDivElement>({ onLeft: goNext, onRight: goPrev });

  const name = d ? (d.formNames?.[lang] ?? d.names[lang] ?? d.names.en) : entry ? displayName(entry, lang) : '';
  const types = d?.types ?? entry?.types ?? [];
  const color = TYPE_COLORS[types[0] ?? 'normal'];
  const accent = TYPE_COLORS[types[1] ?? types[0] ?? 'normal'];
  const flavor = d ? (d.flavorTexts.findLast((f) => f.lang === lang) ?? d.flavorTexts.findLast((f) => f.lang === 'en')) : undefined;
  const total = d ? d.stats.reduce((a, b) => a + b, 0) : 0;
  const offset = reduced ? 0 : 80;

  return createPortal(
    <div
      ref={swipeRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('present.title')}
      className={`fixed inset-0 z-[90] overflow-hidden bg-[#06070d] text-white ${idle ? 'cursor-none' : ''}`}
    >
      {/* Fond aux couleurs du type, en fondu d'un Pokémon à l'autre. */}
      <AnimatePresence initial={false}>
        <m.div
          key={`bg-${types.join('-')}`}
          aria-hidden
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.8 }}
          style={{
            background: `radial-gradient(60rem 40rem at 28% 45%, color-mix(in oklab, ${color.glow} 55%, transparent), transparent 70%), radial-gradient(40rem 30rem at 85% 90%, color-mix(in oklab, ${accent.glow} 35%, transparent), transparent 70%)`,
          }}
        />
      </AnimatePresence>
      <span aria-hidden className="pointer-events-none absolute -bottom-10 right-6 font-mono text-[28vw] leading-none font-black text-white/[0.04] select-none lg:text-[18vw]">
        {formatDexNumber(entry?.speciesId ?? id).slice(1)}
      </span>

      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <m.div
          key={id}
          custom={dir}
          initial={{ opacity: 0, x: dir * offset }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -dir * offset }}
          transition={{ duration: reduced ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="relative mx-auto grid h-full max-w-7xl items-center gap-4 px-6 pt-10 pb-28 md:grid-cols-[1.1fr_1fr] md:gap-10 md:px-12"
        >
          <div className="relative mx-auto grid aspect-square w-[min(70vw,46vh)] place-items-center md:w-[min(44vw,72vh)]">
            <m.div
              className="size-full"
              animate={reduced ? undefined : { y: [0, -14, 0] }}
              transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
            >
              <PokemonImage
                id={id}
                src={d ? (shiny ? d.sprites.artworkShiny : d.sprites.artwork) : undefined}
                shiny={shiny}
                alt={name}
                size={560}
                priority
                className="size-full drop-shadow-[0_30px_40px_rgb(0_0_0_/_0.5)]"
              />
            </m.div>
            <Sparkles active={shiny} burstKey={id} />
          </div>

          <div className="min-w-0">
            <p className="font-mono text-lg font-semibold text-white/60">{formatDexNumber(entry?.speciesId ?? d?.speciesId ?? id)}</p>
            <h2 className="text-5xl font-black tracking-tight text-balance md:text-7xl">{name}</h2>
            <p className="mt-1 text-lg text-white/70 md:text-xl">{d ? (d.genera[lang] ?? d.genera.en) : '\u00a0'}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {types.map((type) => (
                <TypeBadge key={type} type={type} size="md" />
              ))}
            </div>
            <p className="mt-5 hidden max-w-xl text-lg leading-relaxed text-white/85 sm:block">{flavor?.text ?? '\u00a0'}</p>

            {d && (
              <dl className="mt-6 grid max-w-xl gap-1.5 [@media(max-height:760px)_and_(max-width:767px)]:hidden">
                {STAT_KEYS.map((key, i) => (
                  <div key={key} className="grid grid-cols-[7.5rem_2.5rem_1fr] items-center gap-3 text-sm">
                    <dt className="text-white/70">{t(`sort.${key}`)}</dt>
                    <dd className="text-right font-bold tabular-nums">{d.stats[i]}</dd>
                    <dd className="h-2 overflow-hidden rounded-full bg-white/10">
                      <m.div
                        className="h-full rounded-full"
                        style={{ background: statColor(d.stats[i]!) }}
                        initial={{ width: reduced ? `${Math.min(100, (d.stats[i]! / 200) * 100)}%` : 0 }}
                        animate={{ width: `${Math.min(100, (d.stats[i]! / 200) * 100)}%` }}
                        transition={{ duration: reduced ? 0 : 0.8, delay: reduced ? 0 : 0.2 + i * 0.06 }}
                      />
                    </dd>
                  </div>
                ))}
                <div className="mt-1 grid grid-cols-[7.5rem_2.5rem_1fr] gap-3 text-sm">
                  <dt className="font-semibold text-white/70">{t('present.total')}</dt>
                  <dd className="text-right font-black tabular-nums">{total}</dd>
                  <dd className="text-white/60">
                    {t('present.height')} {formatNumber(d.heightM, lang, { style: 'unit', unit: 'meter' })} · {t('present.weight')}{' '}
                    {formatNumber(d.weightKg, lang, { style: 'unit', unit: 'kilogram' })}
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </m.div>
      </AnimatePresence>

      {/* Commandes */}
      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pt-10 pb-5 transition-opacity duration-300 ${idle ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
        onFocus={wake}
      >
        <div className="mx-auto mb-4 h-1 max-w-3xl overflow-hidden rounded-full bg-white/15" aria-hidden>
          {playing && (
            <m.div
              key={progressKey}
              className="h-full bg-white"
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: SLIDE_MS / 1000, ease: 'linear' }}
            />
          )}
        </div>
        <div className="flex items-center justify-center gap-3">
          <ControlButton label={t('present.previous')} onClick={goPrev}>
            <ChevronIcon className="size-6" dir="left" />
          </ControlButton>
          <ControlButton label={playing ? t('present.pause') : t('present.play')} onClick={() => setPlaying((p) => !p)}>
            {playing ? <PauseIcon /> : <PlayIcon />}
          </ControlButton>
          <ControlButton label={t('present.next')} onClick={goNext}>
            <ChevronIcon className="size-6" />
          </ControlButton>
          <span className="mx-1 h-8 w-px bg-white/20" aria-hidden />
          <ControlButton label={t('present.cry')} onClick={playCry}>
            <SpeakerIcon />
          </ControlButton>
          <ControlButton label={t('present.shiny')} onClick={toggleShiny} pressed={shiny}>
            <SparkleIcon filled={shiny} />
          </ControlButton>
          {fullscreen.supported && (
            <ControlButton label={fullscreen.active ? t('present.exitFullscreen') : t('present.fullscreen')} onClick={fullscreen.toggle}>
              {fullscreen.active ? <ShrinkIcon /> : <ExpandIcon />}
            </ControlButton>
          )}
          <ControlButton label={t('present.close')} onClick={close}>
            <CloseIcon />
          </ControlButton>
        </div>
        <p className="mt-3 hidden text-center text-xs text-white/60 md:block">{t('present.keys')}</p>
      </div>
      {/* Annonce du Pokémon affiché, seulement hors lecture automatique (pas de flot d'annonces). */}
      <p className="sr-only" aria-live={playing ? 'off' : 'polite'}>
        {name}
      </p>
    </div>,
    document.body,
  );
}
