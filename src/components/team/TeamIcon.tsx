/** Pictogramme original « équipe » : trois Poké Balls en triangle. */
export function TeamIcon({ className = 'size-4' }: { className?: string }) {
  const ball = (cx: number, cy: number) => (
    <g key={`${cx}-${cy}`}>
      <circle cx={cx} cy={cy} r="4.6" />
      <path d={`M${cx - 4.6} ${cy}h3m3.2 0h3`} />
      <circle cx={cx} cy={cy} r="1.4" />
    </g>
  );
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
      {ball(12, 6.6)}
      {ball(6.4, 16.6)}
      {ball(17.6, 16.6)}
    </svg>
  );
}
