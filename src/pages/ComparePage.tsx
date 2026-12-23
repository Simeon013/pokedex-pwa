/**
 * Comparateur : jusqu'à 4 Pokémon (sélection partageable dans l'URL `?ids=6,25`), radar des stats,
 * tableau avec meilleures valeurs, faiblesses et résistances. Tout vient de l'index léger : aucun
 * téléchargement supplémentaire.
 */
import { AnimatePresence, m } from 'framer-motion';
import { Link, useSearchParams } from 'react-router';
import { PokemonImage } from '@/components/PokemonImage';
import { PokemonPicker } from '@/components/PokemonPicker';
import { RadarChart } from '@/components/RadarChart';
import { TypeBadge } from '@/components/TypeBadge';
import { CloseIcon } from '@/components/ui/Icons';
import { bestValues, MAX_COMPARED, parseCompareIds, radarScale } from '@/domain/compare';
import { displayName } from '@/domain/filters';
import { STAT_KEYS, type IndexEntry, type TypeName } from '@/domain/models';
import { defensiveProfile } from '@/domain/typeChart';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { formatDexNumber, formatNumber, useLang, useT } from '@/i18n';
import { useIndexStore } from '@/store/pokedexIndex';
import { useSettings } from '@/store/settings';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

/** Couleurs des séries (distinctes en clair comme en sombre). */
const SERIES = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b'];

function TypeList({ items }: { items: Array<{ type: TypeName; multiplier?: number }> }) {
  const t = useT();
  if (!items.length) return <span className="text-sm text-muted">{t('compare.none')}</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((i) => (
        <span key={i.type} className="inline-flex items-center gap-0.5">
          <TypeBadge type={i.type} />
          {i.multiplier !== undefined && i.multiplier !== 2 && i.multiplier !== 0.5 && <span className="text-[10px] font-bold">×{i.multiplier === 0.25 ? '¼' : i.multiplier}</span>}
        </span>
      ))}
    </div>
  );
}

export default function ComparePage() {
  const t = useT();
  useDocumentTitle(t('compare.title'));
  const lang = useLang();
  const reduced = useReducedMotion();
  const shiny = useSettings((s) => s.shiny);
  const byId = useIndexStore((s) => s.byId);
  const [params, setParams] = useSearchParams();
  const ids = parseCompareIds(params.get('ids'));
  const entries = ids.map((id) => byId.get(id)).filter((e): e is IndexEntry => !!e);
  const setIds = (next: number[]) => setParams(next.length ? { ids: next.join(',') } : {}, { replace: true });

  const best = bestValues(entries.map((e) => e.stats));
  const max = radarScale(entries.map((e) => e.stats));
  const colorOf = (id: number) => SERIES[ids.indexOf(id) % SERIES.length]!;

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 pb-16 sm:px-6">
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{t('compare.title')}</h1>
      <p className="mt-1 text-muted">{t('compare.subtitle')}</p>

      <div className="mt-5 max-w-xl">
        {ids.length < MAX_COMPARED ? <PokemonPicker exclude={ids} label={t('compare.addLabel')} placeholder={`${t('compare.add')} : ${t('search.placeholder')}`} onPick={(e) => setIds([...ids, e.id])} /> : <p className="text-sm font-semibold text-muted">{t('compare.full')}</p>}
      </div>

      {entries.length === 0 ? (
        <div className="glass mt-6 rounded-[2rem] p-10 text-center">
          <p className="font-semibold">{t('compare.empty')}</p>
        </div>
      ) : (
        <>
          <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <AnimatePresence initial={false} mode="popLayout">
              {entries.map((e) => {
                const name = displayName(e, lang);
                return (
                  <m.li
                    key={e.id}
                    layout={!reduced}
                    initial={reduced ? false : { opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="glass relative flex flex-col items-center rounded-3xl p-4 text-center"
                    style={{ boxShadow: `inset 0 3px 0 ${colorOf(e.id)}` }}
                  >
                    <button
                      type="button"
                      onClick={() => setIds(ids.filter((x) => x !== e.id))}
                      aria-label={t('compare.remove', { name })}
                      className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg"
                    >
                      <CloseIcon className="size-4" />
                    </button>
                    <PokemonImage id={e.id} alt="" shiny={shiny} size={120} className="size-24 sm:size-28" />
                    <span className="mt-1 font-mono text-xs text-muted">{formatDexNumber(e.speciesId)}</span>
                    <Link to={`/pokemon/${e.id}`} className="font-extrabold hover:underline">
                      <span className="mr-1.5 inline-block size-2.5 rounded-full align-middle" style={{ background: colorOf(e.id) }} aria-hidden />
                      {name}
                    </Link>
                    <div className="mt-2 flex flex-wrap justify-center gap-1">
                      {e.types.map((type) => (
                        <TypeBadge key={type} type={type} />
                      ))}
                    </div>
                  </m.li>
                );
              })}
            </AnimatePresence>
          </ul>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <section className="glass rounded-[2rem] p-5" aria-labelledby="radar-title">
              <h2 id="radar-title" className="text-lg font-extrabold">
                {t('compare.radar')}
              </h2>
              <RadarChart max={max} series={entries.map((e) => ({ key: e.id, name: displayName(e, lang), stats: e.stats, color: colorOf(e.id) }))} />
            </section>

            <section className="glass min-w-0 rounded-[2rem] p-5" aria-labelledby="table-title">
              <h2 id="table-title" className="text-lg font-extrabold">
                {t('compare.table')}
              </h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted">
                      <th scope="col" className="py-2 pr-3 font-semibold">
                        <span className="sr-only">{t('compare.table')}</span>
                      </th>
                      {entries.map((e) => (
                        <th key={e.id} scope="col" className="px-2 py-2 text-right font-bold whitespace-nowrap" style={{ color: colorOf(e.id) }}>
                          {displayName(e, lang)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...STAT_KEYS, 'total' as const].map((key, i) => (
                      <tr key={key} className={`border-t border-line ${key === 'total' ? 'font-bold' : ''}`}>
                        <th scope="row" className="py-2 pr-3 text-left font-semibold whitespace-nowrap">
                          {t(`sort.${key}`)}
                        </th>
                        {entries.map((e) => {
                          const v = key === 'total' ? e.stats.reduce((a, b) => a + b, 0) : (e.stats[i] ?? 0);
                          const isBest = entries.length > 1 && v === best[i];
                          return (
                            <td key={e.id} className={`px-2 py-2 text-right tabular-nums ${isBest ? 'font-black text-fg' : 'text-fg/80'}`}>
                              {isBest && (
                                <span aria-hidden className="mr-1 text-amber-400">
                                  ★
                                </span>
                              )}
                              {formatNumber(v, lang)}
                              {isBest && <span className="sr-only"> ({t('compare.best')})</span>}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4" aria-label={`${t('compare.weaknesses')} / ${t('compare.resistances')}`}>
            {entries.map((e) => {
              const p = defensiveProfile(e.types);
              return (
                <div key={e.id} className="glass rounded-3xl p-4">
                  <h3 className="font-extrabold" style={{ color: colorOf(e.id) }}>
                    {displayName(e, lang)}
                  </h3>
                  <p className="mt-3 text-xs font-bold text-muted uppercase">{t('compare.weaknesses')}</p>
                  <TypeList items={p.weaknesses} />
                  <p className="mt-3 text-xs font-bold text-muted uppercase">{t('compare.resistances')}</p>
                  <TypeList items={p.resistances} />
                  {p.immunities.length > 0 && (
                    <>
                      <p className="mt-3 text-xs font-bold text-muted uppercase">{t('compare.immunities')}</p>
                      <TypeList items={p.immunities.map((type) => ({ type }))} />
                    </>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
