/**
 * Page Pokédex : barre de types rapide, tri, compteur, grille virtualisée.
 */
import { m } from 'framer-motion';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { FiltersPanel, SORT_KEYS } from '@/components/FiltersPanel';
import { LearnChips, useAllowedIds } from '@/components/LearnFilter';
import { ErrorState } from '@/components/Feedback';
import { PokemonCard, PokemonCardSkeleton } from '@/components/PokemonCard';
import { TypeIcon } from '@/components/TypeIcon';
import { Chip } from '@/components/ui/Chip';
import { ArrowUpDownIcon, FilterIcon } from '@/components/ui/Icons';
import { IconButton } from '@/components/ui/IconButton';
import { VirtualGrid } from '@/components/VirtualGrid';
import { loadDexes } from '@/api/queries';
import { activeFilterCount, applyFilters, type DexContext, type SortKey } from '@/domain/filters';
import { DEXES, dexFormRegion, dexGames, dexInfo, dexLabel, dexNumbers, type DexesFile } from '@/domain/regionalDex';
import { TYPE_NAMES, type IndexEntry } from '@/domain/models';
import { TYPE_COLORS } from '@/domain/typeChart';
import { useOnline } from '@/hooks/useOnline';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { formatNumber, useLang, useT } from '@/i18n';
import { useCollectionSets } from '@/store/collection';
import { selectFilterState, useFilters } from '@/store/filters';
import { useIndexStore } from '@/store/pokedexIndex';
import { useSettings } from '@/store/settings';
import { useShallow } from 'zustand/react/shallow';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { hasShell } from '@/shell';

/**
 * Les cartes montées dans cette fenêtre après l'affichage de la liste apparaissent en cascade.
 * Au défilement, pas d'animation : animer chaque carte qui entre coûtait des images (saccades).
 */
const CASCADE_WINDOW_MS = 900;

/** Pokédex régional choisi : numéros chargés à la demande (null = national). */
function useDexContext(slug: string | null): DexContext | null | 'loading' | 'error' {
  const [file, setFile] = useState<DexesFile | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!slug || file) return;
    setFailed(false);
    loadDexes().then(setFile, () => setFailed(true));
  }, [slug, file]);
  return useMemo(() => {
    if (!slug) return null;
    if (failed) return 'error';
    const dex = file?.[slug];
    if (!file) return 'loading';
    if (!dex) return null;
    return { numbers: dexNumbers(dex), formRegion: dexFormRegion(slug) };
  }, [slug, file, failed]);
}

function DexSelect({ value, onChange }: { value: string | null; onChange: (slug: string | null) => void }) {
  const t = useT();
  const lang = useLang();
  return (
    <label className="flex items-center gap-1.5 text-xs font-medium text-muted">
      <span aria-hidden>{t('dex.label')}</span>
      <select
        value={value ?? ''}
        aria-label={t('dex.choose')}
        onChange={(e) => onChange(e.target.value || null)}
        className="h-7 max-w-[11rem] cursor-pointer rounded-lg border border-line bg-surface px-1.5 text-xs font-bold text-fg"
      >
        <option value="">{t('dex.national')}</option>
        {DEXES.map((d) => (
          <option key={d.slug} value={d.slug}>
            {dexLabel(d, lang)}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function ListPage() {
  const t = useT();
  useDocumentTitle(t('nav.pokedex'));
  const lang = useLang();
  const online = useOnline();
  const reduced = useReducedMotion();
  const shiny = useSettings((s) => s.shiny);
  const { status, index, error, progress, load } = useIndexStore();
  const filters = useFilters(useShallow(selectFilterState));
  const { toggleType, setSort, setDir, reset } = useFilters(useShallow((s) => ({ toggleType: s.toggleType, setSort: s.setSort, setDir: s.setDir, reset: s.reset })));

  // Lien depuis une fiche (« Qui d'autre l'apprend ? ») : /pokedex?move=earthquake ou ?ability=levitate.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const move = params.get('move');
    const ability = params.get('ability');
    if (!move && !ability) return;
    reset();
    useFilters.setState({ move: move && /^[a-z0-9-]{1,40}$/.test(move) ? move : null, ability: ability && /^[a-z0-9-]{1,40}$/.test(ability) ? ability : null });
    setParams({}, { replace: true });
  }, [params, reset, setParams]);
  // Lien direct vers un Pokédex régional : /pokedex?dex=paldea.
  useEffect(() => {
    const dex = params.get('dex');
    if (dex === null) return;
    useFilters.setState({ dex: dexInfo(dex) ? dex : null });
    setParams({}, { replace: true });
  }, [params, setParams]);
  const collection = useCollectionSets();
  const [panelOpen, setPanelOpen] = useState(false);
  const closePanel = useCallback(() => setPanelOpen(false), []);

  // Le filtrage (1 351 entrées) est rapide, mais on le rend interruptible pour garder la saisie fluide.
  const deferredFilters = useDeferredValue(filters);
  const allowed = useAllowedIds(deferredFilters.move, deferredFilters.ability);
  const dex = useDexContext(deferredFilters.dex);
  const dexReady = dex !== 'loading' && dex !== 'error';
  const results = useMemo(
    () => (index && allowed !== 'loading' && allowed !== 'error' && dexReady ? applyFilters(index.entries, deferredFilters, collection, lang, allowed, dex) : []),
    [index, deferredFilters, collection, lang, allowed, dex, dexReady],
  );
  const learnPending = allowed === 'loading' || dex === 'loading';
  const dexNums = dexReady && dex ? dex.numbers : null;

  // Arrivée depuis l'instantané pré-rendu : les cartes sont déjà à l'écran, pas de cascade
  // (un fondu les ferait « réapparaître » et retarderait l'affichage principal mesuré, LCP).
  const shownAt = useRef(hasShell() ? -Infinity : 0);
  const firstReady = useRef(true);
  useEffect(() => {
    if (status !== 'ready') return;
    if (firstReady.current && shownAt.current === -Infinity) {
      firstReady.current = false;
      return;
    }
    firstReady.current = false;
    shownAt.current = performance.now();
  }, [status, deferredFilters]);

  const renderItem = useCallback(
    (entry: IndexEntry, i: number) => {
      const inCascade = performance.now() - shownAt.current < CASCADE_WINDOW_MS;
      return (
        <PokemonCard entry={entry} lang={lang} reducedMotion={reduced} shiny={shiny} priority={i < 6} appearDelay={inCascade ? Math.min(i, 24) * 0.03 : null} dexNumber={dexNums?.get(entry.speciesId)} />
      );
    },
    [lang, reduced, shiny, dexNums],
  );

  const count = activeFilterCount(filters);

  return (
    <div className="pb-16">
      <h1 className="sr-only">{t('nav.pokedex')}</h1>

      {/* Barre d'outils pleine largeur : types rapides + tri + filtres */}
      <div className="sticky top-[69px] z-30 mb-4 border-b border-line bg-bg/75 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 pt-3 pb-2.5 sm:px-6">
        <div className="flex items-center gap-2">
          <div className="no-scrollbar -my-1 flex flex-1 gap-1.5 overflow-x-auto py-1" role="group" aria-label={t('filters.types')}>
            {TYPE_NAMES.map((type) => {
              const c = TYPE_COLORS[type];
              return (
                <Chip key={type} selected={filters.types.includes(type)} onClick={() => toggleType(type)} activeStyle={{ backgroundColor: c.bg, color: c.fg }}>
                  <TypeIcon type={type} className="size-3.5" />
                  {t(`types.${type}`)}
                </Chip>
              );
            })}
          </div>
          <label className="glass hidden h-11 items-center gap-2 rounded-2xl pr-2 pl-3 md:flex">
            <ArrowUpDownIcon className="size-4 text-muted" />
            <span className="sr-only">{t('filters.sort')}</span>
            <select
              value={filters.sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="h-full cursor-pointer appearance-none bg-transparent text-sm font-semibold outline-none"
            >
              {SORT_KEYS.map((k) => (
                <option key={k} value={k} className="bg-bg">
                  {t(`sort.${k}`)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setDir(filters.dir === 'asc' ? 'desc' : 'asc')}
              className="grid size-7 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
              aria-label={t(filters.dir === 'asc' ? 'filters.asc' : 'filters.desc')}
              title={t(filters.dir === 'asc' ? 'filters.asc' : 'filters.desc')}
            >
              <span aria-hidden className={`transition-transform ${filters.dir === 'desc' ? 'rotate-180' : ''}`}>
                ↑
              </span>
            </button>
          </label>
          <IconButton label={t('filters.open')} badge={count} onClick={() => setPanelOpen(true)} aria-haspopup="dialog">
            <FilterIcon />
          </IconButton>
        </div>
        <LearnChips />
        <div className="mt-2 flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {status === 'ready' && !learnPending ? (
            // Titre de niveau 2 : les cartes (h3) suivent une hiérarchie continue.
            <h2 className="text-xs font-medium text-muted" aria-live="polite">
              {results.length === 1 ? t('list.resultsOne') : t('list.results', { count: formatNumber(results.length, lang) })}
              {dexInfo(filters.dex) && <span> · {dexGames(dexInfo(filters.dex)!, lang)}</span>}
            </h2>
          ) : (
            <span />
          )}
          <DexSelect value={filters.dex} onChange={(slug) => useFilters.getState().setDex(slug)} />
        </div>
      </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">

      {status === 'error' && <ErrorState message={error ?? t('app.errorIndex')} offline={!online} onRetry={() => void load(true)} />}

      {(status === 'loading' || status === 'idle') && (
        <div aria-busy="true">
          <p role="status" className="mb-3 text-sm text-muted">
            {progress ? t('app.buildingIndex', { done: progress.done, total: progress.total }) : t('app.loadingIndex')}
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3.5">
            {Array.from({ length: 18 }, (_, i) => (
              <div key={i} className="h-[248px]">
                <PokemonCardSkeleton />
              </div>
            ))}
          </div>
        </div>
      )}

      {status === 'ready' && learnPending && (
        <p role="status" className="my-8 text-center text-sm text-muted">
          {t('learn.loading')}
        </p>
      )}

      {status === 'ready' && dex === 'error' && <ErrorState message={t('dex.error')} offline={!online} onRetry={() => location.reload()} />}

      {status === 'ready' && allowed === 'error' && <ErrorState message={t('learn.error')} offline={!online} onRetry={() => location.reload()} />}

      {status === 'ready' && !learnPending && allowed !== 'error' && dex !== 'error' && results.length === 0 && (
        <m.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass mx-auto my-12 max-w-md rounded-3xl p-8 text-center">
          <p className="text-4xl" aria-hidden>
            🔍
          </p>
          <p className="mt-3 font-semibold">{t('list.empty')}</p>
          <button type="button" onClick={reset} className="mt-4 h-10 rounded-2xl bg-accent px-5 text-sm font-bold text-accent-fg">
            {t('list.resetFilters')}
          </button>
        </m.div>
      )}

      {status === 'ready' && results.length > 0 && (
        <VirtualGrid items={results} getKey={(e) => e.id} renderItem={renderItem} label={t('list.gridLabel')} />
      )}

      </div>

      <FiltersPanel open={panelOpen} onClose={closePanel} resultCount={results.length} />
    </div>
  );
}
