/** Analyse d'équipe : alertes, tableau défensif (type × membre), couverture offensive. */
import { PokemonImage } from '@/components/PokemonImage';
import { TypeBadge } from '@/components/TypeBadge';
import type { TypeName } from '@/domain/models';
import type { CoverageCell, DefenseRow, TeamWarning } from '@/domain/team';
import { useT } from '@/i18n';

/** ×4, ×2, ½, ¼, ×0 ; rien pour ×1. */
function multiplierLabel(m: number): string {
  if (m === 0.25) return '¼';
  if (m === 0.5) return '½';
  if (m === 1) return '';
  return `×${m}`;
}

function cellClass(m: number): string {
  if (m >= 4) return 'bg-red-600 text-white';
  if (m >= 2) return 'bg-red-500/20 text-red-800 dark:text-red-200';
  if (m === 0) return 'bg-slate-500/25 text-fg';
  if (m <= 0.25) return 'bg-emerald-600 text-white';
  if (m < 1) return 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200';
  return '';
}

export function Warnings({ warnings }: { warnings: TeamWarning[] }) {
  const t = useT();
  if (warnings.length === 0) return <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{t('team.noWarning')}</p>;
  return (
    <ul className="grid gap-2">
      {warnings.map((w) => (
        <li key={w.kind === 'not-covered' ? 'nc' : w.type} className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-500/12 px-3.5 py-2.5 text-sm">
          <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <path d="M12 3 2 20h20L12 3zM12 10v4.5M12 17.5v.01" />
          </svg>
          {w.kind === 'shared-weakness' ? (
            <>
              <span>{t('team.sharedWeakness', { n: w.count })}</span>
              <TypeBadge type={w.type} />
              <span>{t('team.noResist')}</span>
            </>
          ) : (
            <>
              <span>{t('team.notCovered')}</span>
              <span className="flex flex-wrap gap-1">
                {w.types.map((type) => (
                  <TypeBadge key={type} type={type} />
                ))}
              </span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export function DefenseTable({ rows, members }: { rows: DefenseRow[]; members: Array<{ id: number; name: string }> }) {
  const t = useT();
  return (
    <div className="-mx-2 overflow-x-auto sm:mx-0">
      <table className="w-full border-separate border-spacing-0.5 text-xs">
        <caption className="sr-only">{t('team.defenseCaption')}</caption>
        <thead>
          <tr>
            <th scope="col" className="px-1 py-1 text-left font-semibold text-muted">
              {t('team.attackType')}
            </th>
            {members.map((m, i) => (
              <th key={`${m.id}-${i}`} scope="col" className="w-9 px-0 py-1">
                <PokemonImage id={m.id} alt={m.name} size={32} className="mx-auto size-8" />
              </th>
            ))}
            <th scope="col" className="w-12 px-1 py-1 text-center font-semibold text-muted">
              {t('team.weakCount')}
            </th>
            <th scope="col" className="w-12 px-1 py-1 text-center font-semibold text-muted">
              {t('team.resistCount')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const alarming = r.weak >= 3 && r.resist + r.immune === 0;
            return (
              <tr key={r.type}>
                <th scope="row" className="py-0.5 pr-1 text-left font-normal">
                  <TypeBadge type={r.type} />
                </th>
                {r.multipliers.map((m, i) => (
                  <td key={i} className={`h-7 rounded-md text-center font-bold tabular-nums ${cellClass(m)}`}>
                    {multiplierLabel(m)}
                    {m === 1 && <span className="sr-only">×1</span>}
                  </td>
                ))}
                <td className={`text-center font-bold tabular-nums ${alarming ? 'text-red-700 dark:text-red-300' : r.weak ? '' : 'text-muted'}`}>{r.weak}</td>
                <td className={`text-center font-bold tabular-nums ${r.resist + r.immune ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted'}`}>{r.resist + r.immune}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Coverage({ cells, names }: { cells: CoverageCell[]; names: string[] }) {
  const t = useT();
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {cells.map((c) => {
        const strong = c.best >= 2;
        const weak = c.best < 1;
        const by = c.by.map((i) => names[i]).filter(Boolean);
        return (
          <li
            key={c.type}
            className={`flex flex-col gap-1 rounded-2xl border px-2.5 py-2 ${strong ? 'border-emerald-500/50 bg-emerald-500/10' : weak ? 'border-red-500/40 bg-red-500/8' : 'border-line bg-surface'}`}
          >
            <span className="flex items-center justify-between gap-1">
              <TypeBadge type={c.type as TypeName} />
              <span className={`text-sm font-black tabular-nums ${strong ? 'text-emerald-700 dark:text-emerald-300' : weak ? 'text-red-700 dark:text-red-300' : 'text-muted'}`}>
                {c.best === 0.5 ? '×½' : `×${c.best}`}
              </span>
            </span>
            <span className="truncate text-[11px] text-muted" title={by.join(', ')}>
              {strong && by.length ? by.join(', ') : strong ? '' : t('team.noSuperEffective')}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
