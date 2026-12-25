/** Carte d'un membre : image, types, 4 attaques au choix parmi celles qu'il peut apprendre. */
import { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { prettifySlug } from '@/api/normalize';
import { loadLearnset, loadPokemonAbilities } from '@/api/queries';
import { hasAnalysisEffect, itemSpriteUrl, type AbilitiesItemsTable } from '@/domain/abilitiesItems';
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
import { formatDexNumber, useLang, useT, type MessageKey } from '@/i18n';

interface Props {
  member: TeamMember;
  index: number;
  count: number;
  entry: IndexEntry | undefined;
  table: MovesTable | null;
  extras: AbilitiesItemsTable | null;
  onMove: (slot: number, move: string | null) => void;
  onExtra: (field: 'ability' | 'item', slug: string | null) => void;
  onShift: (delta: -1 | 1) => void;
  onRemove: () => void;
}

function ItemSprite({ slug }: { slug: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [slug]);
  if (failed) return <span className="size-6 shrink-0" />;
  return <img src={itemSpriteUrl(slug)} alt="" width={24} height={24} className="size-6 shrink-0 [image-rendering:pixelated]" onError={() => setFailed(true)} />;
}

export function MemberCard({ member, index, count, entry, table, extras, onMove, onExtra, onShift, onRemove }: Props) {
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

  const abilities = useResource<Array<{ slug: string; hidden: boolean }>>(`abilities:${member.id}`, (o) => loadPokemonAbilities(member.id, o));
  // Talent par défaut : le premier talent normal du Pokémon.
  useEffect(() => {
    const list = abilities.data;
    if (list?.length && (!member.ability || !list.some((a) => a.slug === member.ability))) onExtra('ability', (list.find((a) => !a.hidden) ?? list[0]!).slug);
  }, [abilities.data, member.ability]);
  const abilityName = (slug: string) => {
    const a = extras?.abilities[slug];
    return a ? (a.names[lang] ?? a.names.en) : prettifySlug(slug);
  };
  const itemsByCategory = useMemo(() => {
    if (!extras) return [];
    return extras.itemCategories.map((c) => ({
      slug: c.slug,
      items: Object.entries(extras.items)
        .filter(([, it]) => it.category === c.slug)
        .map(([slug, it]) => ({ slug, label: it.names[lang] ?? it.names.en }))
        .sort((a, b) => a.label.localeCompare(b.label, lang)),
    }));
  }, [extras, lang]);
  const abilityInfo = member.ability ? extras?.abilities[member.ability] : undefined;
  const itemInfo = member.item ? extras?.items[member.item] : undefined;
  const effectNote = (field: 'ability' | 'item', slug: string | undefined) =>
    slug && hasAnalysisEffect[field](slug) ? <span className="font-semibold text-emerald-700 dark:text-emerald-300"> {t('team.inAnalysis')}</span> : null;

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

      <div className="relative grid gap-2 sm:grid-cols-2">
        <div className="grid min-w-0 content-start gap-1">
          <label htmlFor={`${baseId}-ability`} className="text-xs font-semibold text-muted">
            {t('team.ability')}
          </label>
          <select
            id={`${baseId}-ability`}
            value={member.ability ?? ''}
            disabled={abilities.status !== 'ready'}
            onChange={(e) => onExtra('ability', e.target.value || null)}
            className="h-9 min-w-0 rounded-xl border border-line bg-surface px-2.5 text-sm font-semibold disabled:opacity-50"
          >
            {abilities.status !== 'ready' && <option value="">{abilities.status === 'error' ? t('detail.sectionError') : t('team.loadingMoves')}</option>}
            {abilities.data?.map((a) => (
              <option key={a.slug} value={a.slug}>
                {abilityName(a.slug)}
                {a.hidden ? ` (${t('team.hiddenAbility')})` : ''}
              </option>
            ))}
          </select>
          {abilityInfo && (
            <p className="text-xs text-muted">
              {abilityInfo.descriptions[lang] ?? abilityInfo.descriptions.en}
              {effectNote('ability', member.ability)}
            </p>
          )}
        </div>
        <div className="grid min-w-0 content-start gap-1">
          <label htmlFor={`${baseId}-item`} className="text-xs font-semibold text-muted">
            {t('team.item')}
          </label>
          <div className="flex min-w-0 items-center gap-1.5">
            {member.item && <ItemSprite slug={member.item} />}
            <select
              id={`${baseId}-item`}
              value={member.item ?? ''}
              disabled={!extras}
              onChange={(e) => onExtra('item', e.target.value || null)}
              className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-surface px-2.5 text-sm font-semibold disabled:opacity-50"
            >
              <option value="">{t('team.noItem')}</option>
              {itemsByCategory.map((c) => (
                <optgroup key={c.slug} label={t(`team.itemCategory.${c.slug}` as MessageKey)}>
                  {c.items.map((it) => (
                    <option key={it.slug} value={it.slug}>
                      {it.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          {itemInfo && (
            <p className="text-xs text-muted">
              {itemInfo.descriptions[lang] ?? itemInfo.descriptions.en}
              {effectNote('item', member.item)}
            </p>
          )}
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
      <Link
        to={`/damage?${new URLSearchParams({
          a: String(member.id),
          ...(member.moves.length ? { am: member.moves.join('.'), m: member.moves[0]! } : {}),
          ...(member.ability ? { aab: member.ability } : {}),
          ...(member.item ? { ait: member.item } : {}),
        })}`}
        className="relative inline-flex items-center gap-1.5 self-start rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold hover:bg-surface-2"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
        </svg>
        {t('damage.calcThis')}
      </Link>
    </li>
  );
}
