/**
 * Recherche inversée dans le Pokédex : choisir une attaque (« qui apprend Séisme ? ») ou un
 * talent (« qui peut avoir Lévitation ? »). Les tables sont embarquées et chargées à la demande.
 */
import { useEffect, useId, useMemo, useState, type KeyboardEvent } from 'react';
import { loadAbilitiesItems, loadLearners, loadMovesTable } from '@/api/queries';
import { normalizeText } from '@/domain/filters';
import { allowedIds, type LearnersFile } from '@/domain/learners';
import type { Lang, TypeName } from '@/domain/models';
import { useLang, useT } from '@/i18n';
import { useFilters } from '@/store/filters';
import { TypeBadge } from './TypeBadge';
import { CloseIcon } from './ui/Icons';

export interface LearnOption {
  slug: string;
  name: string;
  type?: TypeName;
}

interface Catalog {
  learners: LearnersFile;
  moves: LearnOption[];
  abilities: LearnOption[];
}

const byLang = new Map<Lang, Promise<Catalog>>();

function loadCatalog(lang: Lang): Promise<Catalog> {
  const cached = byLang.get(lang);
  if (cached) return cached;
  const p = Promise.all([loadLearners(), loadMovesTable(), loadAbilitiesItems()]).then(([learners, movesTable, ai]) => {
    const sort = (list: LearnOption[]) => list.sort((a, b) => a.name.localeCompare(b.name, lang));
    const moves = sort(
      Object.keys(learners.moves).flatMap((slug) => {
        const m = movesTable.moves[slug];
        return m ? [{ slug, name: m.names[lang] ?? m.names.en, type: m.type }] : [];
      }),
    );
    const abilities = sort(
      Object.keys(learners.abilities).flatMap((slug) => {
        const a = ai.abilities[slug];
        return a ? [{ slug, name: a.names[lang] ?? a.names.en }] : [];
      }),
    );
    return { learners, moves, abilities };
  });
  p.catch(() => byLang.delete(lang));
  byLang.set(lang, p);
  return p;
}

/** Catalogue (noms dans la langue choisie), seulement quand `needed`. */
export function useLearnCatalog(needed: boolean): { data: Catalog | null; error: boolean } {
  const lang = useLang();
  const [state, setState] = useState<{ lang: Lang; data: Catalog | null; error: boolean }>({ lang, data: null, error: false });
  useEffect(() => {
    if (!needed) return;
    let alive = true;
    loadCatalog(lang).then(
      (data) => alive && setState({ lang, data, error: false }),
      () => alive && setState({ lang, data: null, error: true }),
    );
    return () => {
      alive = false;
    };
  }, [needed, lang]);
  return state.lang === lang ? state : { data: null, error: false };
}

/**
 * Pokémon autorisés par la recherche inversée : null sans attaque ni talent choisi,
 * `'loading'` tant que la table n'est pas chargée.
 */
export function useAllowedIds(move: string | null, ability: string | null): Set<number> | null | 'loading' | 'error' {
  const { data, error } = useLearnCatalog(Boolean(move || ability));
  return useMemo(() => {
    if (!move && !ability) return null;
    if (error) return 'error';
    if (!data) return 'loading';
    return allowedIds(data.learners, { move, ability });
  }, [data, error, move, ability]);
}

export function nameOf(options: LearnOption[] | undefined, slug: string | null): string | null {
  if (!slug) return null;
  return options?.find((o) => o.slug === slug)?.name ?? slug;
}

/** Champ de recherche avec suggestions (combobox) ; la valeur choisie s'affiche en pastille. */
function OptionPicker({ label, placeholder, options, value, onChange }: { label: string; placeholder: string; options: LearnOption[] | null; value: string | null; onChange: (slug: string | null) => void }) {
  const t = useT();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const id = useId();
  const results = useMemo(() => {
    const nq = normalizeText(q);
    if (!nq || !options) return [];
    const starts: LearnOption[] = [];
    const contains: LearnOption[] = [];
    for (const o of options) {
      const n = normalizeText(o.name);
      if (n.startsWith(nq)) starts.push(o);
      else if (n.includes(nq) || o.slug.includes(nq.replace(/ /g, '-'))) contains.push(o);
    }
    return [...starts, ...contains].slice(0, 8);
  }, [q, options]);
  const pick = (o: LearnOption) => {
    onChange(o.slug);
    setQ('');
    setActive(0);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1));
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
    else if (e.key === 'Enter' && results[active]) pick(results[active]);
    else if (e.key === 'Escape' && q) setQ('');
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const selected = options?.find((o) => o.slug === value);
  const expanded = open && results.length > 0;
  return (
    <div>
      <label htmlFor={`${id}-input`} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {value ? (
        <div className="flex min-h-10 items-center justify-between gap-2 rounded-xl border border-accent bg-surface px-3 py-1.5">
          <span className="flex items-center gap-2 text-sm font-bold">
            {selected?.name ?? value}
            {selected?.type && <TypeBadge type={selected.type} />}
          </span>
          <button type="button" onClick={() => onChange(null)} className="grid size-7 place-items-center rounded-full hover:bg-surface-2" aria-label={t('learn.clear', { name: selected?.name ?? value })}>
            <CloseIcon className="size-4" />
          </button>
        </div>
      ) : (
        <div className="relative">
          <input
            id={`${id}-input`}
            type="search"
            role="combobox"
            autoComplete="off"
            aria-expanded={expanded}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={expanded && results[active] ? `${id}-${results[active].slug}` : undefined}
            placeholder={options ? placeholder : t('learn.loading')}
            disabled={!options}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKey}
            className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-accent disabled:opacity-60"
          />
          {expanded && (
            <ul id={`${id}-list`} role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-auto rounded-2xl border border-line bg-bg p-1.5 shadow-2xl">
              {results.map((o, i) => (
                <li
                  key={o.slug}
                  id={`${id}-${o.slug}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() => pick(o)}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-sm ${i === active ? 'bg-surface-2' : ''}`}
                >
                  <span className="font-semibold">{o.name}</span>
                  {o.type && <TypeBadge type={o.type} />}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** Section du panneau de filtres. */
export function LearnFilter() {
  const t = useT();
  const move = useFilters((s) => s.move);
  const ability = useFilters((s) => s.ability);
  const setMove = useFilters((s) => s.setMove);
  const setAbility = useFilters((s) => s.setAbility);
  const { data, error } = useLearnCatalog(true);
  return (
    <div className="grid gap-3">
      <OptionPicker label={t('learn.move')} placeholder={t('learn.movePlaceholder')} options={data?.moves ?? null} value={move} onChange={setMove} />
      <OptionPicker label={t('learn.ability')} placeholder={t('learn.abilityPlaceholder')} options={data?.abilities ?? null} value={ability} onChange={setAbility} />
      {error && <p className="text-sm text-red-700 dark:text-red-300">{t('learn.error')}</p>}
      <p className="text-xs text-muted">{t('learn.hint')}</p>
    </div>
  );
}

/** Pastilles « Apprend : Séisme ✕ » au-dessus de la grille. */
export function LearnChips() {
  const t = useT();
  const move = useFilters((s) => s.move);
  const ability = useFilters((s) => s.ability);
  const setMove = useFilters((s) => s.setMove);
  const setAbility = useFilters((s) => s.setAbility);
  const { data } = useLearnCatalog(Boolean(move || ability));
  if (!move && !ability) return null;
  const chips = [
    move && { key: 'move', text: t('learn.chipMove', { name: nameOf(data?.moves, move)! }), clear: () => setMove(null) },
    ability && { key: 'ability', text: t('learn.chipAbility', { name: nameOf(data?.abilities, ability)! }), clear: () => setAbility(null) },
  ].filter(Boolean) as Array<{ key: string; text: string; clear: () => void }>;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t('learn.active')}>
      {chips.map((c) => (
        <li key={c.key} className="flex items-center gap-1 rounded-full bg-accent py-1 pr-1 pl-3 text-xs font-bold text-accent-fg">
          {c.text}
          <button type="button" onClick={c.clear} className="grid size-6 place-items-center rounded-full hover:bg-black/15" aria-label={t('learn.clear', { name: c.text })}>
            <CloseIcon className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

