/**
 * Scintillement du mode shiny : une gerbe d'étoiles à l'activation, puis quelques éclats
 * qui clignotent autour du sprite. Purement décoratif (aria-hidden), désactivé si les
 * animations sont réduites.
 */
import { AnimatePresence, m } from 'framer-motion';
import { useMemo } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const STAR = 'M12 0c.9 5.6 2.9 8.6 9 10.2v1.6c-6.1 1.6-8.1 4.6-9 10.2h-1.2c-.9-5.6-2.9-8.6-9-10.2v-1.6C7.9 8.6 9.9 5.6 10.8 0z';

/** Générateur pseudo-aléatoire reproductible (positions stables d'un rendu à l'autre). */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface Props {
  active: boolean;
  /** Change à chaque activation pour rejouer la gerbe. */
  burstKey: number;
  colors?: string[];
}

export function Sparkles({ active, burstKey, colors = ['#fff7c2', '#ffd84d', '#9be7ff', '#ffffff'] }: Props) {
  const reduced = useReducedMotion();
  const burst = useMemo(() => {
    const rnd = seeded(burstKey + 7);
    return Array.from({ length: 16 }, (_, i) => {
      const angle = (i / 16) * Math.PI * 2 + rnd() * 0.4;
      const dist = 110 + rnd() * 70; // px depuis le centre
      return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, size: 10 + rnd() * 14, color: colors[i % colors.length], delay: rnd() * 0.12 };
    });
  }, [burstKey, colors]);
  const ambient = useMemo(() => {
    const rnd = seeded(42);
    return Array.from({ length: 7 }, (_, i) => ({
      left: 12 + rnd() * 76,
      top: 8 + rnd() * 80,
      size: 8 + rnd() * 12,
      delay: rnd() * 2.4,
      color: colors[i % colors.length],
    }));
  }, [colors]);

  if (reduced) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-10" aria-hidden>
      <AnimatePresence>
        {active &&
          burst.map((s, i) => (
            <m.svg
              key={`${burstKey}-${i}`}
              viewBox="0 0 22 22"
              className="absolute top-1/2 left-1/2 drop-shadow-[0_0_6px_rgba(255,230,120,0.9)]"
              style={{ width: s.size, height: s.size, marginLeft: -s.size / 2, marginTop: -s.size / 2 }}
              initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
              animate={{ x: s.x, y: s.y, scale: [0, 1.3, 0], opacity: [1, 1, 0], rotate: 90 }}
              transition={{ duration: 0.9, delay: s.delay, ease: 'easeOut' }}
            >
              <path d={STAR} fill={s.color} />
            </m.svg>
          ))}
      </AnimatePresence>
      {active &&
        ambient.map((s, i) => (
          <m.svg
            key={`ambient-${i}`}
            viewBox="0 0 22 22"
            className="absolute drop-shadow-[0_0_4px_rgba(255,240,170,0.8)]"
            style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size }}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: [0, 1, 0], opacity: [0, 1, 0], rotate: [0, 45] }}
            transition={{ duration: 1.6, delay: 0.6 + s.delay, repeat: Infinity, repeatDelay: 1.2 + s.delay, ease: 'easeInOut' }}
          >
            <path d={STAR} fill={s.color} />
          </m.svg>
        ))}
    </div>
  );
}

export function SparkleIcon({ className = 'size-5', filled = false }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M10 2c.7 4.4 2.3 6.7 7 8-4.7 1.3-6.3 3.6-7 8-.7-4.4-2.3-6.7-7-8 4.7-1.3 6.3-3.6 7-8zM18.5 13c.4 2.2 1.2 3.3 3.5 4-2.3.7-3.1 1.8-3.5 4-.4-2.2-1.2-3.3-3.5-4 2.3-.7 3.1-1.8 3.5-4z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </svg>
  );
}
