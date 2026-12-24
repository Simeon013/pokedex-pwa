/** Champ de recherche avec suggestions pour choisir un Pokémon (comparateur, équipes). */
import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { PokemonImage } from '@/components/PokemonImage';
import { displayName, suggest } from '@/domain/filters';
import type { IndexEntry } from '@/domain/models';
import { formatDexNumber, useLang, useT } from '@/i18n';
import { useIndexStore } from '@/store/pokedexIndex';

/** Références stables : un `[]` recréé à chaque lecture du store ferait boucler le rendu. */
const NO_ENTRIES: IndexEntry[] = [];
const NONE: readonly number[] = [];

export function PokemonPicker({ onPick, exclude = NONE, label, placeholder }: { onPick: (e: IndexEntry) => void; exclude?: readonly number[]; label: string; placeholder: string }) {
  const t = useT();
  const lang = useLang();
  const entries = useIndexStore((s) => s.index?.entries ?? NO_ENTRIES);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(() => suggest(entries, q, lang, 8).filter((e) => !exclude.includes(e.id)), [entries, q, lang, exclude]);
  const pick = (e: IndexEntry) => {
    onPick(e);
    setQ('');
    setActive(0);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1));
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
    else if (e.key === 'Enter' && results[active]) pick(results[active]);
    else return;
    e.preventDefault();
  };
  return (
    <div className="relative">
      <input
        type="search"
        role="combobox"
        aria-expanded={results.length > 0}
        aria-controls={listId}
        aria-activedescendant={results[active] ? `${listId}-${results[active].id}` : undefined}
        aria-label={label}
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKey}
        className="w-full rounded-2xl border border-line bg-surface px-4 py-3 outline-none focus:border-accent"
      />
      {results.length > 0 && (
        <ul id={listId} role="listbox" aria-label={t('search.suggestions')} className="glass glass-blur absolute inset-x-0 top-full z-30 mt-2 max-h-80 overflow-auto rounded-2xl p-1.5 shadow-2xl">
          {results.map((e, i) => (
            <li
              key={e.id}
              id={`${listId}-${e.id}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => pick(e)}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 ${i === active ? 'bg-surface-2' : ''}`}
            >
              <PokemonImage id={e.id} alt="" size={36} className="size-9" />
              <span className="font-mono text-xs text-muted">{formatDexNumber(e.speciesId)}</span>
              <span className="font-semibold">{displayName(e, lang)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
