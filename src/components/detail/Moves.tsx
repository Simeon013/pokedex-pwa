/**
 * Attaques apprises : choix du jeu, onglets par méthode (niveau, CT, œuf, maître, autres),
 * tableau triable et description dépliable. Données : table embarquée des attaques
 * (`public/data/moves.json`) + attaques du Pokémon (une requête, déjà en cache après la fiche).
 */
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { prettifySlug } from '@/api/normalize';
import { loadLearnset, loadMovesTable } from '@/api/queries';
import { TypeBadge } from '@/components/TypeBadge';
import type { TypeName } from '@/domain/models';
import {
  defaultVersionGroup,
  isStab,
  METHOD_GROUPS,
  rowsFor,
  sortRows,
  versionGroupsOf,
  type DamageClass,
  type Learnset,
  type MethodGroup,
  type MoveRow,
  type MoveSortKey,
  type MovesTable,
  type VersionGroupInfo,
} from '@/domain/moves';
import { ResourceName, useLocalizedName } from '@/hooks/useLocalizedName';
import { useResource } from '@/hooks/useResource';
import { formatNumber, useLang, useT, type MessageKey } from '@/i18n';
import { SectionSkeleton } from './Section';

const INITIAL_ROWS = 40;

/** Derniers choix, gardés d'une fiche à l'autre pendant la session. */
const remembered: { versionGroup?: string; group: MethodGroup; sort: MoveSortKey; dir: 'asc' | 'desc' } = {
  group: 'level-up',
  sort: 'level',
  dir: 'asc',
};

const CLASS_COLORS: Record<DamageClass, string> = {
  physical: '#e2552e',
  special: '#3b7fdc',
  status: '#8b8f98',
};

/** Pictogrammes originaux : éclat (physique), ondes (spéciale), demi-cercle (statut). */
export function DamageClassIcon({ value, className = 'size-5' }: { value: DamageClass; className?: string }) {
  const color = CLASS_COLORS[value];
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden>
      <rect width="20" height="20" rx="6" fill={color} />
      {value === 'physical' && <path d="M10 3.5l1.6 3.9 4.1-1.1-2.3 3.6 3.1 2.6-4.2.4.2 4.2-2.5-3.4-2.5 3.4.2-4.2-4.2-.4 3.1-2.6-2.3-3.6 4.1 1.1z" fill="#fff" />}
      {value === 'special' && (
        <g fill="none" stroke="#fff" strokeWidth="1.7">
          <circle cx="10" cy="10" r="2.2" fill="#fff" />
          <circle cx="10" cy="10" r="4.6" />
          <circle cx="10" cy="10" r="7" opacity=".6" />
        </g>
      )}
      {value === 'status' && (
        <g>
          <circle cx="10" cy="10" r="5.8" fill="none" stroke="#fff" strokeWidth="1.7" />
          <path d="M10 4.2a5.8 5.8 0 0 1 0 11.6z" fill="#fff" />
        </g>
      )}
    </svg>
  );
}

const GROUP_LABELS: Record<MethodGroup, MessageKey> = {
  'level-up': 'moves.levelUp',
  machine: 'moves.machine',
  egg: 'moves.egg',
  tutor: 'moves.tutor',
  other: 'moves.other',
};

interface Column {
  key: MoveSortKey;
  label: MessageKey;
  /** Libellé complet pour les lecteurs d'écran quand l'en-tête est abrégé. */
  full?: MessageKey;
  className: string;
  numeric?: boolean;
}

function SortHeader({ col, sort, dir, onSort }: { col: Column; sort: MoveSortKey; dir: 'asc' | 'desc'; onSort: (k: MoveSortKey) => void }) {
  const t = useT();
  const active = sort === col.key;
  return (
    <th scope="col" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : undefined} className={`px-1.5 py-2 font-semibold ${col.className}`}>
      <button
        type="button"
        onClick={() => onSort(col.key)}
        className={`inline-flex items-center gap-0.5 rounded-md whitespace-nowrap hover:text-fg ${col.numeric ? 'flex-row-reverse' : ''} ${active ? 'text-fg' : ''}`}
      >
        {col.full ? (
          <>
            <span aria-hidden>{t(col.label)}</span>
            <span className="sr-only">{t(col.full)}</span>
          </>
        ) : (
          t(col.label)
        )}
        <svg viewBox="0 0 12 12" className={`size-3 transition-transform ${active ? '' : 'opacity-0'} ${active && dir === 'desc' ? 'rotate-180' : ''}`} aria-hidden>
          <path d="M3 7.5l3-3 3 3" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </th>
  );
}

function MoveName({ row }: { row: MoveRow }) {
  const lang = useLang();
  return <>{row.info ? (row.info.names[lang] ?? row.info.names.en) : prettifySlug(row.slug)}</>;
}

function MoveDetails({ row, id, colSpan, pokemonId }: { row: MoveRow; id: string; colSpan: number; pokemonId: number }) {
  const t = useT();
  const lang = useLang();
  const info = row.info;
  const description = info ? (info.descriptions[lang] ?? info.descriptions.en) : undefined;
  const method = useLocalizedName('move-learn-method', row.method);
  return (
    <tr id={id} className="bg-surface-2/60">
      <td colSpan={colSpan} className="px-3 pt-1 pb-3 text-sm">
        <p className="text-muted">{description ?? t('moves.noDescription')}</p>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {info && <span>{t(`moves.class.${info.damageClass}`)}</span>}
          {info?.pp != null && <span className="sm:hidden">{t('moves.ppValue', { n: info.pp })}</span>}
          {info && info.priority !== 0 && <span>{t('moves.priority', { n: info.priority > 0 ? `+${info.priority}` : info.priority })}</span>}
          {row.method !== 'level-up' && row.method !== 'machine' && <span>{method}</span>}
        </p>
        <Link to={`/pokedex?move=${row.slug}`} className="mt-2 inline-block text-xs font-bold text-accent-text underline-offset-2 hover:underline">
          {t('learn.whoElseMove', { name: info ? (info.names[lang] ?? info.names.en) : prettifySlug(row.slug) })} →
        </Link>
        {info && info.damageClass !== 'status' && (info.power ?? 0) > 1 && (
          <Link to={`/damage?a=${pokemonId}&m=${row.slug}`} className="mt-2 ml-4 inline-block text-xs font-bold text-accent-text underline-offset-2 hover:underline">
            {t('damage.calcMove', { name: info.names[lang] ?? info.names.en })} →
          </Link>
        )}
      </td>
    </tr>
  );
}

function MovesTableView({ rows, group, types, sort, dir, onSort, pokemonId }: { rows: MoveRow[]; group: MethodGroup; types: readonly TypeName[]; sort: MoveSortKey; dir: 'asc' | 'desc'; onSort: (k: MoveSortKey) => void; pokemonId: number }) {
  const t = useT();
  const lang = useLang();
  const baseId = useId();
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  const columns: Column[] = [
    ...(group === 'level-up' ? [{ key: 'level' as const, label: 'moves.colLevel' as const, full: 'moves.colLevelFull' as const, className: 'w-10 text-right', numeric: true }] : []),
    { key: 'name', label: 'moves.colName', className: 'text-left sm:w-64' },
    { key: 'type', label: 'moves.colType', className: 'hidden text-left sm:table-cell' },
    { key: 'class', label: 'moves.colClass', full: 'moves.colClassFull', className: 'hidden w-10 text-center sm:table-cell' },
    { key: 'power', label: 'moves.colPower', full: 'moves.colPowerFull', className: 'w-12 text-right', numeric: true },
    { key: 'accuracy', label: 'moves.colAccuracy', full: 'moves.colAccuracyFull', className: 'w-14 text-right', numeric: true },
    { key: 'pp', label: 'moves.colPp', className: 'hidden w-9 text-right sm:table-cell', numeric: true },
  ];
  const shown = all ? rows : rows.slice(0, INITIAL_ROWS);
  const dash = <span aria-label={t('moves.none')}>—</span>;

  return (
    <>
      <div className="-mx-2 overflow-x-auto sm:mx-0">
        <table className="w-full border-collapse text-sm">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              {columns.map((c) => (
                <SortHeader key={c.key} col={c} sort={sort} dir={dir} onSort={onSort} />
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => {
              const key = `${row.slug}|${row.level}`;
              const detailsId = `${baseId}-${row.slug}-${row.level}`;
              const expanded = open === key;
              const info = row.info;
              const stab = isStab(info, types);
              return (
                <Fragment key={key}>
                  <tr className={`border-b border-line/60 ${expanded ? 'bg-surface-2/60' : ''}`}>
                    {group === 'level-up' && <td className="px-1.5 py-1.5 text-right text-muted tabular-nums">{row.level > 0 ? row.level : t('moves.evolutionLevel')}</td>}
                    <td className="px-1.5 py-1.5">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={expanded ? detailsId : undefined}
                        onClick={() => setOpen(expanded ? null : key)}
                        className="group flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-md text-left font-semibold"
                      >
                        <span className="decoration-2 underline-offset-4 group-hover:underline">
                          <MoveName row={row} />
                        </span>
                        {info && (
                          <span className="flex items-center gap-1.5 sm:hidden">
                            <TypeBadge type={info.type} />
                            <DamageClassIcon value={info.damageClass} className="size-4" />
                            <span className="sr-only">{t(`moves.class.${info.damageClass}`)}</span>
                          </span>
                        )}
                        {group === 'other' && (
                          <span className="text-xs font-normal text-muted">
                            <ResourceName kind="move-learn-method" slug={row.method} />
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="hidden px-1.5 py-1.5 sm:table-cell">{info && <TypeBadge type={info.type} />}</td>
                    <td className="hidden px-1.5 py-1.5 sm:table-cell">
                      {info && (
                        <span className="flex justify-center" title={t(`moves.class.${info.damageClass}`)}>
                          <DamageClassIcon value={info.damageClass} />
                          <span className="sr-only">{t(`moves.class.${info.damageClass}`)}</span>
                        </span>
                      )}
                    </td>
                    <td className={`px-1.5 py-1.5 text-right tabular-nums ${stab ? 'font-extrabold' : ''}`}>
                      {info?.power ?? dash}
                      {stab && <span className="sr-only"> {t('moves.stabShort')}</span>}
                    </td>
                    <td className="px-1.5 py-1.5 text-right whitespace-nowrap tabular-nums">{info?.accuracy != null ? formatNumber(info.accuracy / 100, lang, { style: 'percent' }) : dash}</td>
                    <td className="hidden px-1.5 py-1.5 text-right tabular-nums sm:table-cell">{info?.pp ?? dash}</td>
                  </tr>
                  {expanded && <MoveDetails row={row} id={detailsId} colSpan={columns.length} pokemonId={pokemonId} />}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > INITIAL_ROWS && (
        <button type="button" onClick={() => setAll((a) => !a)} className="mt-3 text-sm font-semibold text-muted hover:text-fg">
          {all ? t('detail.showLess') : t('detail.showMore', { n: rows.length - INITIAL_ROWS })}
        </button>
      )}
    </>
  );
}

function VersionGroupOption({ group }: { group: VersionGroupInfo }) {
  const lang = useLang();
  return <option value={group.slug}>{group.names?.[lang] ?? group.names?.en ?? prettifySlug(group.slug)}</option>;
}

/** Vrai dès que l'élément approche de l'écran (puis le reste) : rien n'est chargé avant. */
function useNearScreen<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === 'undefined') return setNear(true);
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '800px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return [ref, near];
}

/** Section des attaques : données chargées seulement quand on s'en approche. */
export function Moves(props: { pokemonId: number; types: readonly TypeName[] }) {
  const [ref, near] = useNearScreen<HTMLDivElement>();
  return <div ref={ref}>{near ? <MovesContent {...props} /> : <SectionSkeleton lines={6} />}</div>;
}

function MovesContent({ pokemonId, types }: { pokemonId: number; types: readonly TypeName[] }) {
  const t = useT();
  const lang = useLang();
  const selectId = useId();
  const learnset = useResource<Learnset>(`learnset:${pokemonId}`, (o) => loadLearnset(pokemonId, o));
  const [table, setTable] = useState<MovesTable | null>(null);
  const [tableFailed, setTableFailed] = useState(false);
  const [versionGroup, setVersionGroup] = useState<string | undefined>(remembered.versionGroup);
  const [group, setGroup] = useState<MethodGroup>(remembered.group);
  const [sort, setSort] = useState<MoveSortKey>(remembered.sort);
  const [dir, setDir] = useState<'asc' | 'desc'>(remembered.dir);

  useEffect(() => {
    let cancelled = false;
    loadMovesTable()
      .then((tbl) => !cancelled && setTable(tbl))
      .catch(() => !cancelled && setTableFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const groups = useMemo(
    () => (learnset.data ? versionGroupsOf(learnset.data, table?.versionGroups ?? []) : []),
    [learnset.data, table],
  );
  // Jeu affiché : le dernier choisi s'il existe pour ce Pokémon, sinon le plus récent avec des attaques par niveau.
  const vg = groups.find((g) => g.slug === versionGroup)?.slug ?? (learnset.data ? defaultVersionGroup(learnset.data, groups) : undefined);
  const list = useMemo(() => (vg && learnset.data?.[vg]) || [], [vg, learnset.data]);
  const counts = useMemo(() => Object.fromEntries(METHOD_GROUPS.map((g) => [g, rowsFor(list, g, null).length])) as Record<MethodGroup, number>, [list]);
  // Onglet affiché : le dernier choisi s'il a des attaques dans ce jeu, sinon le premier non vide.
  const activeGroup = counts[group] > 0 ? group : (METHOD_GROUPS.find((g) => counts[g] > 0) ?? group);
  const effectiveSort = sort === 'level' && activeGroup !== 'level-up' ? 'name' : sort;
  const rows = useMemo(
    () => sortRows(rowsFor(list, activeGroup, table), effectiveSort, effectiveSort === sort ? dir : 'asc', lang),
    [list, activeGroup, table, effectiveSort, sort, dir, lang],
  );

  if (learnset.status === 'loading' || (!table && !tableFailed)) return <SectionSkeleton lines={6} />;
  if (learnset.status === 'error' || tableFailed)
    return (
      <p className="text-sm text-muted">
        {t('detail.sectionError')}{' '}
        <button
          type="button"
          onClick={() => {
            setTableFailed(false);
            learnset.retry();
            loadMovesTable().then(setTable, () => setTableFailed(true));
          }}
          className="font-semibold text-fg underline"
        >
          {t('app.retry')}
        </button>
      </p>
    );
  if (!vg) return <p className="text-sm text-muted">{t('moves.empty')}</p>;

  const onSort = (k: MoveSortKey) => {
    const nextDir = k === effectiveSort ? (dir === 'asc' ? 'desc' : 'asc') : ['power', 'accuracy', 'pp'].includes(k) ? 'desc' : 'asc';
    setSort(k);
    setDir(nextDir);
    remembered.sort = k;
    remembered.dir = nextDir;
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label htmlFor={selectId} className="text-sm font-semibold text-muted">
          {t('moves.game')}
        </label>
        <select
          id={selectId}
          value={vg}
          onChange={(e) => {
            setVersionGroup(e.target.value);
            remembered.versionGroup = e.target.value;
          }}
          className="h-9 max-w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-sm font-semibold"
        >
          {groups.map((g) => (
            <VersionGroupOption key={g.slug} group={g} />
          ))}
        </select>
      </div>

      <div role="group" aria-label={t('moves.methods')} className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {METHOD_GROUPS.filter((g) => counts[g] > 0).map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={g === activeGroup}
            onClick={() => {
              setGroup(g);
              remembered.group = g;
            }}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors ${
              g === activeGroup ? 'border-transparent bg-accent text-accent-fg' : 'border-line bg-surface hover:bg-surface-2'
            }`}
          >
            {t(GROUP_LABELS[g])}
            <span className={`text-xs ${g === activeGroup ? '' : 'text-muted'}`}>{counts[g]}</span>
          </button>
        ))}
      </div>

      <MovesTableView key={`${vg}|${activeGroup}`} rows={rows} group={activeGroup} types={types} sort={effectiveSort} dir={effectiveSort === sort ? dir : 'asc'} onSort={onSort} pokemonId={pokemonId} />

      <p className="mt-3 text-xs text-muted">{t('moves.legend')}</p>
    </div>
  );
}
