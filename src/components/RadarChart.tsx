/** Radar hexagonal des 6 stats de base, un polygone par Pokémon (animé à l'apparition). */
import { m } from 'framer-motion';
import { radarPoints } from '@/domain/compare';
import { STAT_KEYS, type BaseStats } from '@/domain/models';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useT } from '@/i18n';

export interface RadarSeries {
  key: string | number;
  name: string;
  stats: BaseStats;
  color: string;
}

const SIZE = 320;
const R = 108;
const C = SIZE / 2;

export function RadarChart({ series, max }: { series: RadarSeries[]; max: number }) {
  const t = useT();
  const reduced = useReducedMotion();
  const ring = (f: number) => radarPoints([max, max, max, max, max, max], R * f, max, C, C).map((p) => p.join(',')).join(' ');
  const axes = radarPoints([max, max, max, max, max, max], R, max, C, C);
  const labels = radarPoints([max, max, max, max, max, max], R + 26, max, C, C);
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="mx-auto w-full max-w-[360px]" role="img" aria-label={t('compare.radarAlt', { names: series.map((s) => s.name).join(', ') })}>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon key={f} points={ring(f)} fill="none" stroke="currentColor" className="text-fg/12" strokeWidth={1} />
      ))}
      {axes.map(([x, y], i) => (
        <line key={i} x1={C} y1={C} x2={x} y2={y} stroke="currentColor" className="text-fg/12" />
      ))}
      {labels.map(([x, y], i) => (
        <text key={STAT_KEYS[i]} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-muted text-[11px] font-semibold">
          {t(`sort.${STAT_KEYS[i]!}`)}
        </text>
      ))}
      <text x={C + 4} y={C - R - 2} className="fill-muted text-[9px]" aria-hidden>
        {max}
      </text>
      {series.map((s, i) => {
        const pts = radarPoints(s.stats, R, max, C, C);
        return (
          <m.g key={s.key} initial={reduced ? false : { scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6, delay: i * 0.1, ease: [0.22, 1, 0.36, 1] }} style={{ transformOrigin: `${C}px ${C}px` }}>
            <polygon points={pts.map((p) => p.join(',')).join(' ')} fill={s.color} fillOpacity={0.18} stroke={s.color} strokeWidth={2.2} strokeLinejoin="round" />
            {pts.map(([x, y], j) => (
              <circle key={j} cx={x} cy={y} r={3} fill={s.color} />
            ))}
          </m.g>
        );
      })}
    </svg>
  );
}
