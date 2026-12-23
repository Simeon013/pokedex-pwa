/** Carte d'un membre : image, types, 4 attaques au choix parmi celles qu'il peut apprendre. */
import { useId, useMemo } from 'react';
import { Link } from 'react-router';
import { prettifySlug } from '@/api/normalize';
import { loadLearnset } from '@/api/queries';
import { DamageClassIcon } from '@/components/detail/Moves';
import { PokemonImage } from '@/components/PokemonImage';
import { TypeBadge } from '@/components/TypeBadge';
import { ChevronIcon, CloseIcon } from '@/components/ui/Icons';
import { displayName } from '@/domain/filters';
import type { IndexEntry } from '@/domain/models';
import { isStab, type Learnset, type MovesTable } from '@/domain/moves';
import { MOVES_PER_MEMBER, type TeamMember } from '@/domain/team';
import { TYPE_COLORS } from '@/domain/typeChart';
import { useResource } from '@/hooks/useResource';
import { formatDexNumber, useLang, useT } from '@/i18n';

interface Props {
  member: TeamMember;
  index: number;
  count: number;
  entry: IndexEntry | undefined;
  table: MovesTable | null;
  onMove: (slot: number, move: string | null) => void;
  onShift: (delta: -1 | 1) => void;
  onRemove: () => void;
}

export function MemberCard({ member, index, count, entry, table, onMove, onShift, onRemove }: Props) {
  const t = useT();
  const lang = useLang();
  const baseId = useId();
  const learnset = useResource<Learnset>(`learnset:${member.id}`, (o) => loadLearnset(member.id, o));
  const name = entry ? displayName(entry, lang) : `#${member.id}`;
  const moveName = (slug: string) => {
    const info = table?.moves[slug];
    return info ? (info.names[lang] ?? info.names.en) : prettifySlug(slug);
  };

  // Toutes les attaques apprises dans au moins un jeu, par ordre alphabétique.
  const options = useMemo(() => {
    const all = new Set<string>();
    for (const list of Object.values(learnset.data ?? {})) for (const [slug] of list) if (!table || table.moves[slug]) all.add(slug);
    return [...all].map((slug) => ({ slug, label: moveName(slug) })).sort((a, b) => a.label.localeCompare(b.label, lang));
    // moveName ne dépend que de table et lang.
  }, [learnset.data, table, lang]);

  const glow = entry ? TYPE_COLORS[entry.types[0]!].glow : 'transparent';

  return (
    <li className="glass relative flex flex-col gap-3 overflow-hidden rounded-3xl p-4">
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 size-44 rounded-full opacity-40 blur-3xl" style={{ background: glow }} />
      <div className="relative flex items-start gap-3">
        <PokemonImage id={member.id} alt="" size={80} className="size-20 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs text-muted">{entry ? formatDexNumber(entry.speciesId) : ''}</p>
          <h3 className="truncate text-lg font-bold">
            <Link to={`/pokemon/${member.id}`} className="hover:underline">
              {name}
            </Link>
          </h3>
          <div className="mt-1 flex flex-wrap gap-1">{entry?.types.map((type) => <TypeBadge key={type} type={type} />)}</div>
        </div>
        <div className="flex shrink-0 gap-0.5">
          <button type="button" onClick={() => onShift(-1)} disabled={index === 0} aria-label={t('team.moveBefore', { name })} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30">
            <ChevronIcon dir="left" />
          </button>
          <button type="button" onClick={() => onShift(1)} disabled={index === count - 1} aria-label={t('team.moveAfter', { name })} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30">
            <ChevronIcon dir="right" />
          </button>
          <button type="button" onClick={onRemove} aria-label={t('team.remove', { name })} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg">
            <CloseIcon className="size-4" />
          </button>
        </div>
      </div>

      <fieldset className="relative grid gap-1.5">
        <legend className="mb-1 text-xs font-semibold text-muted">{t('team.movesOf', { name })}</legend>
        {Array.from({ length: MOVES_PER_MEMBER }, (_, slot) => {
          const value = member.moves[slot] ?? '';
          // Un emplacement n'est disponible qu'une fois le précédent rempli (pas de trou).
          const disabled = slot > member.moves.length || learnset.status !== 'ready';
          const info = value ? table?.moves[value] : undefined;
          const id = `${baseId}-${slot}`;
          return (
            <div key={slot} className="flex items-center gap-2">
              <label htmlFor={id} className="sr-only">
                {t('team.moveSlot', { n: slot + 1 })}
              </label>
              <select
                id={id}
                value={value}
                disabled={disabled}
                onChange={(e) => onMove(slot, e.target.value || null)}
                className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-surface px-2.5 text-sm font-semibold disabled:opacity-50"
              >
                <option value="">{learnset.status === 'loading' ? t('team.loadingMoves') : learnset.status === 'error' ? t('detail.sectionError') : `${t('team.moveSlot', { n: slot + 1 })} —`}</option>
                {options
                  .filter((o) => o.slug === value || !member.moves.includes(o.slug))
                  .map((o) => (
                    <option key={o.slug} value={o.slug}>
                      {o.label}
                    </option>
                  ))}
              </select>
              <span className="flex w-[8.75rem] shrink-0 items-center justify-end gap-1.5">
                {info && (
                  <>
                    <TypeBadge type={info.type} />
                    <DamageClassIcon value={info.damageClass} className="size-4 shrink-0" />
                    <span className={`w-7 text-right text-xs tabular-nums ${entry && isStab(info, entry.types) ? 'font-extrabold' : 'text-muted'}`}>{info.power ?? '—'}</span>
                    <span className="sr-only">
                      {t(`moves.class.${info.damageClass}`)}, {t('moves.colPowerFull')} {info.power ?? t('moves.none')}
                    </span>
                  </>
                )}
              </span>
            </div>
          );
        })}
      </fieldset>
    </li>
  );
}
