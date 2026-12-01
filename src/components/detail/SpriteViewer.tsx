/**
 * Visionneuse 2D de la fiche :
 * - vues officiel / HOME / animé (GIF) / pixel, face ou dos, mâle ou femelle ;
 * - bascule shiny (globale, touche S) avec fondu enchaîné et gerbe d'étoiles ;
 * - légère parallaxe qui suit le pointeur (souris uniquement, désactivée si animations réduites) ;
 * - `layoutId` partagé avec la carte de la liste pour la transition « sprite qui vole ».
 */
import { AnimatePresence, m, useIsPresent, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { SpriteUrls } from '@/domain/models';
import { artworkUrl, availableViews, hasBack, hasFemaleVariant, PIXEL_VIEWS, pixelSpriteUrl, spriteFor, type SpriteView } from '@/domain/sprites';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useT } from '@/i18n';
import { useSettings } from '@/store/settings';
import { SparkleIcon, Sparkles } from '../Sparkles';

interface Props {
  id: number;
  name: string;
  /** Visuels de la fiche ; absents pendant le chargement (on affiche l'artwork dérivé de l'id). */
  sprites: SpriteUrls | undefined;
  glow: string;
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl border border-line bg-surface p-0.5 text-xs">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-2.5 py-1.5 font-semibold whitespace-nowrap transition-colors ${value === o.value ? 'bg-surface-2 text-fg shadow-sm' : 'text-muted hover:text-fg'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

interface StageImageProps {
  src: string | null;
  alt: string;
  view: SpriteView;
  reduced: boolean;
  onError: () => void;
  unavailable: string;
}

/** Un visuel de la scène ; pendant sa sortie (fondu enchaîné), il est masqué aux technologies d'assistance. */
function StageImage({ src, alt, view, reduced, onError, unavailable }: StageImageProps) {
  const present = useIsPresent();
  const pixel = PIXEL_VIEWS.has(view);
  return (
    <m.div
      aria-hidden={present ? undefined : true}
      data-exiting={present ? undefined : ''}
      className="absolute inset-0 grid place-items-center"
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.92, filter: 'blur(6px) brightness(1.8)' }}
      animate={{ opacity: 1, scale: 1, filter: 'blur(0px) brightness(1)' }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.04, filter: 'blur(4px) brightness(1.6)' }}
      transition={{ duration: reduced ? 0.15 : 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          draggable={false}
          decoding="async"
          fetchPriority="high"
          onError={onError}
          className={`max-h-full max-w-full object-contain drop-shadow-[0_24px_30px_rgb(0_0_0_/_0.4)] ${
            pixel ? 'size-full [image-rendering:pixelated]' : view === 'animated' ? 'h-3/5 w-3/5 [image-rendering:pixelated]' : 'size-full'
          }`}
        />
      ) : (
        <p className="max-w-56 text-center text-sm text-muted">{unavailable}</p>
      )}
    </m.div>
  );
}

export function SpriteViewer({ id, name, sprites, glow }: Props) {
  const t = useT();
  const reduced = useReducedMotion();
  const shiny = useSettings((s) => s.shiny);
  const toggleShiny = useSettings((s) => s.toggleShiny);
  const [view, setView] = useState<SpriteView>('artwork');
  const [back, setBack] = useState(false);
  const [female, setFemale] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);

  // Nouveau Pokémon : on revient à l'artwork de face si la vue courante n'existe pas.
  const views = sprites ? availableViews(sprites) : (['artwork'] as SpriteView[]);
  useEffect(() => {
    if (!views.includes(view)) setView('artwork');
    setBack(false);
    setFemale(false);
  }, [id]);

  const canBack = sprites ? hasBack(sprites, view) : false;
  const canFemale = sprites ? hasFemaleVariant(sprites, view) : false;
  const choice = { shiny, back: back && canBack, female: female && canFemale };
  const src = sprites ? spriteFor(sprites, view, choice) : artworkUrl(id, shiny);
  // Repli si une URL ne charge pas (artwork absent pour certaines formes) : rendu HOME, puis sprite pixel.
  const [failed, setFailed] = useState<string | null>(null);
  const fallback = view === 'artwork' ? (shiny ? (sprites?.homeShiny ?? pixelSpriteUrl(id, true)) : (sprites?.home ?? pixelSpriteUrl(id))) : null;
  const shown = src && src === failed ? fallback : src;

  // Gerbe d'étoiles à chaque activation, quelle qu'en soit l'origine (bouton, en-tête, touche S).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (shiny) setBurstKey((k) => k + 1);
  }, [shiny]);

  // Parallaxe : rotation douce selon la position du pointeur dans la scène.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rx = useSpring(useTransform(py, [-0.5, 0.5], [7, -7]), { stiffness: 150, damping: 18 });
  const ry = useSpring(useTransform(px, [-0.5, 0.5], [-9, 9]), { stiffness: 150, damping: 18 });
  const tx = useSpring(useTransform(px, [-0.5, 0.5], [-10, 10]), { stiffness: 150, damping: 18 });
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== 'mouse' || !stageRef.current) return;
    const r = stageRef.current.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onLeave = () => {
    px.set(0);
    py.set(0);
  };

  const viewLabel = t(`sprite.${view}`);
  const alt = t(shiny ? 'sprite.altShiny' : 'sprite.alt', { name, view: viewLabel });

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        ref={stageRef}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        className="relative grid size-[min(340px,72vw)] place-items-center [perspective:900px]"
      >
        <m.div
          aria-hidden
          className="absolute inset-[10%] rounded-full blur-2xl"
          animate={{ opacity: shiny ? 0.9 : 0.55, scale: shiny ? 1.08 : 1 }}
          transition={{ duration: 0.6 }}
          style={{ background: shiny ? `radial-gradient(circle, #fff3b0 0%, ${glow} 45%, transparent 70%)` : `radial-gradient(circle, ${glow} 0%, transparent 70%)` }}
        />
        <m.div
          data-sprite-stage
          layoutId={reduced ? undefined : `sprite-${id}`}
          transition={{ layout: { type: 'spring', stiffness: 170, damping: 24, mass: 0.9 } }}
          className="relative size-full" style={reduced ? undefined : { rotateX: rx, rotateY: ry, x: tx }}>
          <AnimatePresence mode="popLayout" initial={false}>
            <StageImage
              // Clé = URL affichée : l'arrivée des données (même artwork) ne relance pas le fondu.
              key={shown ?? `none-${view}`}
              src={shown}
              alt={alt}
              view={view}
              reduced={reduced}
              onError={() => shown && setFailed(shown)}
              unavailable={t('sprite.unavailable')}
            />
          </AnimatePresence>
        </m.div>
        <Sparkles active={shiny} burstKey={burstKey} />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {views.length > 1 && (
          <Segmented
            label={t('sprite.views')}
            value={view}
            onChange={setView}
            options={views.map((v) => ({ value: v, label: t(`sprite.${v}`) }))}
          />
        )}
        {canBack && (
          <Segmented
            label={t('sprite.facing')}
            value={back ? 'back' : 'front'}
            onChange={(v) => setBack(v === 'back')}
            options={[
              { value: 'front', label: t('sprite.front') },
              { value: 'back', label: t('sprite.back') },
            ]}
          />
        )}
        {canFemale && (
          <Segmented
            label={t('sprite.gender')}
            value={female ? 'female' : 'male'}
            onChange={(v) => setFemale(v === 'female')}
            options={[
              { value: 'male', label: t('sprite.male') },
              { value: 'female', label: t('sprite.female') },
            ]}
          />
        )}
        <button
          type="button"
          aria-pressed={shiny}
          onClick={toggleShiny}
          title={t('sprite.shinyHint')}
          className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
            shiny ? 'border-transparent bg-gradient-to-r from-amber-300 via-yellow-200 to-sky-200 text-black' : 'border-line bg-surface text-fg hover:bg-surface-2'
          }`}
        >
          <SparkleIcon className="size-4" filled={shiny} />
          {t('sprite.shiny')}
          <span className="sr-only">{t(shiny ? 'sprite.shinyOn' : 'sprite.shinyOff')}</span>
          {shiny && !reduced && (
            <m.span
              aria-hidden
              className="absolute inset-y-0 w-8 -skew-x-12 bg-white/60"
              initial={{ left: '-30%' }}
              animate={{ left: '130%' }}
              transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 2.2, ease: 'easeInOut' }}
            />
          )}
        </button>
      </div>
    </div>
  );
}
