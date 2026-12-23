/**
 * Ma collection : anneaux de complétion (vus, capturés, shiny, favoris), progression par région,
 * listes de Pokémon marqués, export / import JSON.
 */
import { m } from 'framer-motion';
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { PokemonCard } from '@/components/PokemonCard';
import { ProgressRing } from '@/components/ProgressRing';
import { VirtualGrid } from '@/components/VirtualGrid';
import { collectionProgress, ratio, type Progress } from '@/domain/collection';
import type { IndexEntry } from '@/domain/models';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { formatNumber, useLang, useT, type MessageKey } from '@/i18n';
import { exportCollection, useCollection, useCollectionSets, type CollectionList } from '@/store/collection';
import { useIndexStore } from '@/store/pokedexIndex';
import { useSettings } from '@/store/settings';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const KINDS: Array<{ list: CollectionList; key: MessageKey; color: string }> = [
  { list: 'seen', key: 'collection.seen', color: '#22c55e' },
  { list: 'caught', key: 'collection.caught', color: '#ef4444' },
  { list: 'shinyFound', key: 'collection.shinyFound', color: '#f5b301' },
  { list: 'favorites', key: 'collection.favorites', color: '#ff4d6d' },
];


export default function CollectionPage() {
  const t = useT();
  useDocumentTitle(t('collection.title'));
  const lang = useLang();
  const reduced = useReducedMotion();
  const shiny = useSettings((s) => s.shiny);
  const index = useIndexStore((s) => s.index);
  const species = useIndexStore((s) => s.species);
  const sets = useCollectionSets();
  const state = useCollection();
  const [tab, setTab] = useState<CollectionList>('favorites');
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { overall, byGeneration } = useMemo(() => collectionProgress(species, sets), [species, sets]);
  const listed: IndexEntry[] = useMemo(() => (index ? index.entries.filter((e) => sets[tab].has(e.id)) : []), [index, sets, tab]);
  const valueOf = (p: Progress, list: CollectionList) => p[list];
  /** Pourcentage lisible même au tout début : 0,1 % plutôt que 0 %. */
  const pct = (v: number, total: number) => {
    const r = ratio(v, total);
    return formatNumber(r, lang, { style: 'percent', maximumFractionDigits: r > 0 && r < 0.1 ? 1 : 0 });
  };

  const download = () => {
    const blob = new Blob([exportCollection(state)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pokedex-collection-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setMessage(state.importData(JSON.parse(await file.text())) ? t('collection.imported') : t('collection.importError'));
    } catch {
      setMessage(t('collection.importError'));
    }
  };
  const reset = () => {
    if (window.confirm(t('collection.resetConfirm'))) state.clear();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 pb-16 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{t('collection.title')}</h1>
          <p className="mt-1 max-w-prose text-muted">{t('collection.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={download} className="rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold hover:bg-surface-2">
            ⤓ {t('collection.export')}
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold hover:bg-surface-2">
            ⤒ {t('collection.import')}
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onImport(e)} aria-label={t('collection.import')} />
          <button type="button" onClick={reset} className="rounded-xl border border-line px-3 py-2 text-sm font-semibold text-muted hover:text-fg">
            {t('collection.reset')}
          </button>
        </div>
      </div>
      {message && (
        <p role="status" className="mt-3 text-sm font-semibold">
          {message}
        </p>
      )}

      <section aria-label={t('collection.title')} className="glass mt-6 grid grid-cols-2 gap-6 rounded-[2rem] p-6 sm:grid-cols-4">
        {KINDS.map((k, i) => {
          const v = valueOf(overall, k.list);
          return (
            <div key={k.list} className="flex flex-col items-center gap-2 text-center">
              <ProgressRing value={ratio(v, overall.total)} size={112} stroke={10} color={k.color} delay={i * 0.08} label={`${t(k.key)} : ${t('collection.progress', { value: v, total: overall.total })}`}>
                <span className="text-xl font-black">{pct(v, overall.total)}</span>
              </ProgressRing>
              <p className="font-bold">{t(k.key)}</p>
              <p className="text-xs text-muted">{t('collection.progress', { value: formatNumber(v, lang), total: formatNumber(overall.total, lang) })}</p>
            </div>
          );
        })}
      </section>

      <h2 className="mt-10 text-xl font-extrabold">{t('collection.byRegion')}</h2>
      <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {byGeneration.map((g, i) => (
          <m.li
            key={g.generation}
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.03 * i }}
            className="glass flex items-center gap-4 rounded-2xl p-4"
          >
            <ProgressRing value={ratio(g.seen, g.total)} size={64} stroke={7} color="#22c55e" delay={0.05 * i} label={`${t(`regions.${g.region}` as MessageKey)} : ${t('collection.progress', { value: g.seen, total: g.total })}`}>
              <span className="text-xs font-bold">{pct(g.seen, g.total)}</span>
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                {t(`regions.${g.region}` as MessageKey)} <span className="text-sm font-medium text-muted">· Gen {g.generation}</span>
              </p>
              <p className="text-xs text-muted">
                {t('collection.seen')} {g.seen}/{g.total} · {t('collection.caught')} {g.caught} · {t('collection.shinyFound')} {g.shinyFound}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fg/10" aria-hidden>
                <div className="h-full rounded-full bg-[#ef4444]" style={{ width: pct(g.caught, g.total) }} />
              </div>
            </div>
          </m.li>
        ))}
      </ul>

      <h2 className="mt-10 text-xl font-extrabold">{t('collection.lists')}</h2>
      <div role="tablist" aria-label={t('collection.lists')} className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
        {KINDS.map((k) => (
          <button
            key={k.list}
            role="tab"
            type="button"
            aria-selected={tab === k.list}
            onClick={() => setTab(k.list)}
            className={`rounded-xl px-3 py-2 text-sm font-semibold whitespace-nowrap ${tab === k.list ? 'bg-fg text-bg' : 'border border-line bg-surface text-fg hover:bg-surface-2'}`}
          >
            {t(k.key)} <span className="opacity-70">({formatNumber(state[k.list].length, lang)})</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" className="mt-4">
        {listed.length ? (
          <VirtualGrid
            items={listed}
            getKey={(e) => e.id}
            label={t(KINDS.find((k) => k.list === tab)!.key)}
            renderItem={(e) => <PokemonCard entry={e} lang={lang} reducedMotion={reduced} shiny={shiny} appearDelay={0} />}
          />
        ) : (
          <div className="glass rounded-2xl p-8 text-center">
            <p className="font-semibold">{t('collection.empty')}</p>
            <p className="mt-1 text-sm text-muted">{t('collection.emptyHint')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
