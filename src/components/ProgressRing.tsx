/** Anneau de progression animé (SVG). Le contenu central est libre ; le pourcentage est annoncé via `label`. */
import { m } from 'framer-motion';
import type { ReactNode } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

interface Props {
  value: number;
  size?: number;
  stroke?: number;
  color: string;
  label: string;
  children?: ReactNode;
  delay?: number;
}

export function ProgressRing({ value, size = 96, stroke = 9, color, label, children, delay = 0 }: Props) {
  const reduced = useReducedMotion();
  const r = (size - stroke) / 2;
  const v = Math.min(1, Math.max(0, value));
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-fg/10" />
        <m.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          initial={{ pathLength: reduced ? v : 0 }}
          animate={{ pathLength: v }}
          transition={{ duration: reduced ? 0 : 1.1, delay, ease: [0.22, 1, 0.36, 1] }}
          style={{ opacity: v === 0 ? 0 : 1 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
