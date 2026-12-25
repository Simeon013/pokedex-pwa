/**
 * Calculateur de dégâts : un attaquant, un défenseur, une attaque et le terrain.
 * L'état principal tient dans l'URL (`/damage?a=6&d=445&m=flamethrower`) pour être partagé
 * ou ouvert depuis une fiche.
 */
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { prettifySlug } from '@/api/normalize';
import { loadAbilitiesItems, loadLearnset, loadMovesTable, loadPokemonAbilities } from '@/api/queries';
import { DamageClassIcon } from '@/components/detail/Moves';
import { PokemonImage } from '@/components/PokemonImage';
import { PokemonPicker } from '@/components/PokemonPicker';
import { TypeBadge } from '@/components/TypeBadge';
import type { AbilitiesItemsTable } from '@/domain/abilitiesItems';
import { calculateDamage, DAMAGE_ITEMS, koChance, type NatureEffect, type SideInput, type Weather } from '@/domain/damage';
import { displayName } from '@/domain/filters';
import type { IndexEntry } from '@/domain/models';
import type { Learnset, MovesTable } from '@/domain/moves';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useResource } from '@/hooks/useResource';
import { formatDexNumber, useLang, useT, type MessageKey } from '@/i18n';
import { useIndexStore } from '@/store/pokedexIndex';
import { useTeams } from '@/store/teams';

const STAT_KEYS = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'] as const;
const WEATHERS: Weather[] = ['none', 'sun', 'rain', 'sand', 'snow'];

interface SideSettings {
  level: number;
  evs: number[];
  natures: NatureEffect[];
  stages: number[];
  ability?: string;
  item?: string;
  burned: boolean;
}

const freshSide = (): SideSettings => ({ level: 50, evs: [0, 0, 0, 0, 0, 0], natures: [1, 1, 1, 1, 1, 1], stages: [0, 0, 0, 0, 0, 0], burned: false });

const toInput = (entry: IndexEntry, s: SideSettings): SideInput => ({
  base: entry.stats,
  types: entry.types,
  level: s.level,
  evs: s.evs,
  natures: s.natures,
  stages: s.stages,
  ability: s.ability,
  item: s.item,
  burned: s.burned,
});

const fmt = (n: number, lang: string) => n.toLocaleString(lang, { maximumFractionDigits: 1 });

const field = 'h-9 min-w-0 rounded-xl border border-line bg-surface px-2.5 text-sm font-semibold disabled:opacity-50';

function Labeled({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1">
      <label htmlFor={id} className="text-xs font-semibold text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

function SidePanel({
  role,
  entry,
  settings,
  onEntry,
  onChange,
  extras,
  statIndexes,
  top,
  children,
}: {
  role: 'attacker' | 'defender';
  entry: IndexEntry | undefined;
  settings: SideSettings;
  onEntry: (e: IndexEntry | null) => void;
  onChange: (s: SideSettings) => void;
  extras: AbilitiesItemsTable | null;
  /** Statistiques réglables dans les options avancées. */
  statIndexes: number[];
  /** Affiché sous le titre, avec ou sans Pokémon choisi. */
  top?: ReactNode;
  children?: ReactNode;
}) {
  const t = useT();
  const lang = useLang();
  const id = useId();
  const abilities = useResource<Array<{ slug: string; hidden: boolean }>>(entry ? `abilities:${entry.id}` : null, (o) => loadPokemonAbilities(entry!.id, o));

  // Talent par défaut : le premier talent normal.
  useEffect(() => {
    const list = abilities.data;
    if (list?.length && (!settings.ability || !list.some((a) => a.slug === settings.ability))) onChange({ ...settings, ability: (list.find((a) => !a.hidden) ?? list[0]!).slug });
  }, [abilities.data, settings.ability]);

  const items = useMemo(() => {
    if (!extras) return [];
    return [...DAMAGE_ITEMS]
      .filter((slug) => extras.items[slug])
      .map((slug) => ({ slug, label: extras.items[slug]!.names[lang] ?? extras.items[slug]!.names.en }))
      .sort((a, b) => a.label.localeCompare(b.label, lang));
  }, [extras, lang]);

  const set = <K extends keyof SideSettings>(key: K, value: SideSettings[K]) => onChange({ ...settings, [key]: value });
  const setAt = (key: 'evs' | 'natures' | 'stages', i: number, value: number) => {
    const next = [...settings[key]] as number[];
    next[i] = value;
    onChange({ ...settings, [key]: next } as SideSettings);
  };
  const statName = (i: number) => t(`sort.${STAT_KEYS[i]!}` as MessageKey);

  return (
    <section aria-labelledby={`${id}-title`} className="glass grid content-start gap-3 rounded-3xl p-4">
      <h2 id={`${id}-title`} className="text-sm font-bold tracking-wide text-muted uppercase">
        {t(`damage.${role}`)}
      </h2>
      {top}
      {entry ? (
        <div className="flex items-center gap-3">
          <PokemonImage id={entry.id} alt="" size={80} className="size-20 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs text-muted">{formatDexNumber(entry.speciesId)}</p>
            <p className="truncate text-lg font-bold">{displayName(entry, lang)}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {entry.types.map((type) => (
                <TypeBadge key={type} type={type} />
              ))}
            </div>
          </div>
          <button type="button" onClick={() => onEntry(null)} className="rounded-xl border border-line px-3 py-1.5 text-sm font-bold hover:bg-surface-2">
            {t('damage.change')}
          </button>
        </div>
      ) : (
        <PokemonPicker onPick={(e) => onEntry(e)} label={t('damage.pick')} placeholder={t('damage.pickPlaceholder')} />
      )}

      {entry && (
        <>
          {children}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Labeled id={`${id}-level`} label={t('damage.level')}>
              <input
                id={`${id}-level`}
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                value={settings.level}
                onChange={(e) => set('level', Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                className={field}
              />
            </Labeled>
            <Labeled id={`${id}-ability`} label={t('damage.ability')}>
              <select id={`${id}-ability`} value={settings.ability ?? ''} disabled={abilities.status !== 'ready'} onChange={(e) => set('ability', e.target.value || undefined)} className={field}>
                {abilities.data?.map((a) => (
                  <option key={a.slug} value={a.slug}>
                    {extras?.abilities[a.slug] ? (extras.abilities[a.slug]!.names[lang] ?? extras.abilities[a.slug]!.names.en) : prettifySlug(a.slug)}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled id={`${id}-item`} label={t('damage.item')}>
              <select id={`${id}-item`} value={settings.item ?? ''} disabled={!extras} onChange={(e) => set('item', e.target.value || undefined)} className={`${field} col-span-2 sm:col-span-1`}>
                <option value="">{t('damage.noItem')}</option>
                {items.map((it) => (
                  <option key={it.slug} value={it.slug}>
                    {it.label}
                  </option>
                ))}
              </select>
            </Labeled>
          </div>

          <details className="group rounded-2xl border border-line">
            <summary className="cursor-pointer rounded-2xl px-3 py-2 text-sm font-bold hover:bg-surface-2">{t('damage.advanced')}</summary>
            <div className="grid gap-3 px-3 pt-1 pb-3">
              <p className="text-xs text-muted">{t('damage.advancedHint')}</p>
              {statIndexes.map((i) => (
                <div key={i} className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[1fr_auto_auto]">
                  <Labeled id={`${id}-ev-${i}`} label={`${t('damage.ev', { stat: statName(i) })} : ${settings.evs[i]}`}>
                    <input id={`${id}-ev-${i}`} type="range" min={0} max={252} step={4} value={settings.evs[i]} onChange={(e) => setAt('evs', i, Number(e.target.value))} className="h-9 accent-[var(--color-accent)]" />
                  </Labeled>
                  {i > 0 && (
                    <Labeled id={`${id}-nat-${i}`} label={t('damage.nature', { stat: statName(i) })}>
                      <select id={`${id}-nat-${i}`} value={settings.natures[i]} onChange={(e) => setAt('natures', i, Number(e.target.value))} className={field}>
                        <option value={0.9}>{t('damage.natureMinus')}</option>
                        <option value={1}>{t('damage.natureNeutral')}</option>
                        <option value={1.1}>{t('damage.naturePlus')}</option>
                      </select>
                    </Labeled>
                  )}
                  {i > 0 && (
                    <Labeled id={`${id}-stage-${i}`} label={t('damage.stage', { stat: statName(i) })}>
                      <select id={`${id}-stage-${i}`} value={settings.stages[i]} onChange={(e) => setAt('stages', i, Number(e.target.value))} className={field}>
                        {[6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6].map((s) => (
                          <option key={s} value={s}>
                            {s > 0 ? `+${s}` : s}
                          </option>
                        ))}
                      </select>
                    </Labeled>
                  )}
                </div>
              ))}
              {role === 'attacker' && (
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={settings.burned} onChange={(e) => set('burned', e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
                  {t('damage.burned')}
                </label>
              )}
            </div>
          </details>
        </>
      )}
    </section>
  );
}

function effKey(e: number): MessageKey {
  if (e === 0) return 'damage.eff.x0';
  if (e <= 0.25) return 'damage.eff.x025';
  if (e < 1) return 'damage.eff.x05';
  if (e === 1) return 'damage.eff.x1';
  if (e < 4) return 'damage.eff.x2';
  return 'damage.eff.x4';
}

export default function DamagePage() {
  const t = useT();
  const lang = useLang();
  const baseId = useId();
  useDocumentTitle(t('damage.title'));
  const [params, setParams] = useSearchParams();
  const entries = useIndexStore((s) => s.index?.entries);
  const byId = useMemo(() => new Map((entries ?? []).map((e) => [e.id, e])), [entries]);
  const attacker = byId.get(Number(params.get('a')));
  const defender = byId.get(Number(params.get('d')));
  const moveSlug = params.get('m') ?? '';

  // Talent et objet de départ lus dans l'URL (liens depuis une équipe), puis gérés ici.
  const [aSet, setASet] = useState<SideSettings>(() => ({ ...freshSide(), ability: params.get('aab') ?? undefined, item: params.get('ait') ?? undefined }));
  const [dSet, setDSet] = useState<SideSettings>(() => ({ ...freshSide(), ability: params.get('dab') ?? undefined, item: params.get('dit') ?? undefined }));
  /** Attaques d'un membre d'équipe (classement limité à celles-ci, sauf « toutes »). */
  const teamMoves = useMemo(() => (params.get('am') ?? '').split('.').filter(Boolean), [params]);
  const [showAll, setShowAll] = useState(false);
  const teams = useTeams((s) => s.teams);
  const [weather, setWeather] = useState<Weather>('none');
  const [screen, setScreen] = useState(false);
  const [critical, setCritical] = useState(false);

  const [table, setTable] = useState<MovesTable | null>(null);
  const [extras, setExtras] = useState<AbilitiesItemsTable | null>(null);
  // Tables d'attaques et d'objets (~530 Ko) : chargées seulement une fois un Pokémon choisi,
  // pour ne pas ralentir l'affichage initial de la page.
  const needed = !!(attacker || defender);
  useEffect(() => {
    if (!needed) return;
    loadMovesTable().then(setTable, () => {});
    loadAbilitiesItems().then(setExtras, () => {});
  }, [needed]);

  const learnset = useResource<Learnset>(attacker ? `learnset:${attacker.id}` : null, (o) => loadLearnset(attacker!.id, o));
  const moves = useMemo(() => {
    if (!table || !learnset.data) return [];
    const all = new Set<string>();
    for (const list of Object.values(learnset.data)) for (const [slug] of list) all.add(slug);
    return [...all]
      .map((slug) => ({ slug, info: table.moves[slug] }))
      .filter((m): m is { slug: string; info: NonNullable<typeof m.info> } => !!m.info && m.info.damageClass !== 'status' && (m.info.power ?? 0) > 1)
      .map((m) => ({ ...m, label: m.info.names[lang] ?? m.info.names.en }))
      .sort((a, b) => a.label.localeCompare(b.label, lang));
  }, [table, learnset.data, lang]);
  const move = moves.find((m) => m.slug === moveSlug);

  const update = (key: 'a' | 'd' | 'm', value: string | null) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key === 'a') for (const k of ['m', 'am', 'aab', 'ait']) next.delete(k);
        if (key === 'd') for (const k of ['dab', 'dit']) next.delete(k);
        return next;
      },
      { replace: true },
    );
  const pickSide = (key: 'a' | 'd', e: IndexEntry | null) => {
    (key === 'a' ? setASet : setDSet)(freshSide());
    update(key, e ? String(e.id) : null);
  };
  const swap = () => {
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        const a = p.get('a');
        const d = p.get('d');
        if (d) next.set('a', d);
        else next.delete('a');
        if (a) next.set('d', a);
        else next.delete('d');
        for (const k of ['m', 'am', 'aab', 'ait', 'dab', 'dit']) next.delete(k);
        return next;
      },
      { replace: true },
    );
    setASet(dSet);
    setDSet(aSet);
  };

  const pickMember = (value: string) => {
    const [ti, mi] = value.split(':').map(Number);
    const member = teams[ti!]?.members[mi!];
    if (!member) return;
    setASet({ ...freshSide(), ability: member.ability, item: member.item });
    setShowAll(false);
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.set('a', String(member.id));
        for (const k of ['aab', 'ait']) next.delete(k);
        if (member.moves.length) next.set('am', member.moves.join('.'));
        else next.delete('am');
        if (member.moves[0]) next.set('m', member.moves[0]);
        else next.delete('m');
        return next;
      },
      { replace: true },
    );
  };

  // Classement : dégâts de chaque attaque contre ce défenseur, la plus forte d'abord.
  const ranking = useMemo(() => {
    if (!attacker || !defender || !moves.length) return [];
    const pool = teamMoves.length && !showAll ? moves.filter((m) => teamMoves.includes(m.slug)) : moves;
    return pool
      .map((m) => {
        const r = calculateDamage(toInput(attacker, aSet), toInput(defender, dSet), { slug: m.slug, type: m.info.type, damageClass: m.info.damageClass, power: m.info.power ?? 0 }, { weather, screen, critical });
        return { ...m, min: r.min, max: r.max, hp: r.defenderHp, ko: koChance(r.rolls, r.defenderHp) };
      })
      .sort((a, b) => b.max - a.max || b.min - a.min)
      .slice(0, teamMoves.length && !showAll ? 4 : 8);
  }, [attacker, defender, moves, teamMoves, showAll, aSet, dSet, weather, screen, critical]);

  const result = useMemo(() => {
    if (!attacker || !defender || !move) return null;
    const r = calculateDamage(toInput(attacker, aSet), toInput(defender, dSet), { slug: move.slug, type: move.info.type, damageClass: move.info.damageClass, power: move.info.power ?? 0 }, { weather, screen, critical });
    return { ...r, ko: koChance(r.rolls, r.defenderHp) };
  }, [attacker, defender, move, aSet, dSet, weather, screen, critical]);

  const pct = (n: number) => (result ? Math.min(100, (n / result.defenderHp) * 100) : 0);
  const koText = (ko: { hits: number; chance: number } | null | undefined = result?.ko) => {
    if (!ko) return t('damage.noEffect');
    const { hits, chance } = ko;
    if (hits > 4) return t('damage.many', { hits });
    if (chance >= 1) return hits === 1 ? t('damage.ko1') : t('damage.koN', { hits });
    const c = fmt(chance * 100, lang);
    return hits === 1 ? t('damage.chance1', { chance: c }) : t('damage.chanceN', { chance: c, hits });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-28 lg:pb-10">
      <h1 className="text-3xl font-black tracking-tight">{t('damage.title')}</h1>
      <p className="mt-1 text-muted">{t('damage.intro')}</p>

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <SidePanel role="attacker" entry={attacker} settings={aSet} onEntry={(e) => pickSide('a', e)} onChange={setASet} extras={extras} statIndexes={[1, 3]}
          top={
            teams.some((tm) => tm.members.length) ? (
              <Labeled id={`${baseId}-team`} label={t('damage.fromTeam')}>
                <select id={`${baseId}-team`} value="" onChange={(e) => e.target.value && pickMember(e.target.value)} className={field}>
                  <option value="">{t('damage.fromTeamPlaceholder')}</option>
                  {teams.map((tm, ti) =>
                    tm.members.length ? (
                      <optgroup key={tm.id} label={tm.name}>
                        {tm.members.map((mb, mi) => {
                          const e = byId.get(mb.id);
                          return (
                            <option key={`${mb.id}-${mi}`} value={`${ti}:${mi}`}>
                              {e ? displayName(e, lang) : `#${mb.id}`}
                            </option>
                          );
                        })}
                      </optgroup>
                    ) : null,
                  )}
                </select>
              </Labeled>
            ) : null
          }
        >
          <Labeled id={`${baseId}-move`} label={t('damage.move')}>
            <div className="flex min-w-0 items-center gap-2">
              {move && <DamageClassIcon value={move.info.damageClass} className="size-5 shrink-0" />}
              <select id={`${baseId}-move`} value={move ? move.slug : ''} disabled={!moves.length} onChange={(e) => update('m', e.target.value || null)} className={`${field} flex-1`}>
                <option value="">{moves.length ? t('damage.noMove') : t('damage.loadingMoves')}</option>
                {moves.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.label} · {t(`types.${m.info.type}` as MessageKey)} · {m.info.power}
                  </option>
                ))}
              </select>
            </div>
          </Labeled>
        </SidePanel>

        <div className="flex justify-center lg:pt-16">
          <button type="button" onClick={swap} aria-label={t('damage.swap')} title={t('damage.swap')} className="grid size-11 place-items-center rounded-full border border-line bg-surface hover:bg-surface-2">
            <svg viewBox="0 0 24 24" className="size-5 rotate-90 lg:rotate-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />
            </svg>
          </button>
        </div>

        <SidePanel role="defender" entry={defender} settings={dSet} onEntry={(e) => pickSide('d', e)} onChange={setDSet} extras={extras} statIndexes={[0, 2, 4]} />
      </div>

      <section aria-labelledby={`${baseId}-field`} className="glass mt-4 grid gap-3 rounded-3xl p-4">
        <h2 id={`${baseId}-field`} className="text-sm font-bold tracking-wide text-muted uppercase">
          {t('damage.field')}
        </h2>
        <div role="radiogroup" aria-label={t('damage.weather')} className="flex flex-wrap gap-1.5">
          {WEATHERS.map((w) => (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={weather === w}
              onClick={() => setWeather(w)}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${weather === w ? 'border-transparent bg-fg text-bg' : 'border-line hover:bg-surface-2'}`}
            >
              {t(`damage.weathers.${w}`)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={screen} onChange={(e) => setScreen(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
            {t('damage.screen')}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={critical} onChange={(e) => setCritical(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
            {t('damage.critical')}
          </label>
        </div>
      </section>

      <section aria-labelledby={`${baseId}-result`} aria-live="polite" className="glass mt-4 rounded-3xl p-5">
        <h2 id={`${baseId}-result`} className="text-sm font-bold tracking-wide text-muted uppercase">
          {t('damage.result')}
        </h2>
        {!result ? (
          <p className="mt-2 text-muted">{t('damage.empty')}</p>
        ) : result.max === 0 ? (
          <p className="mt-2 text-2xl font-black">{t('damage.noEffect')}</p>
        ) : (
          <div className="mt-2 grid gap-3">
            <p className="text-3xl font-black tracking-tight" data-testid="damage-percent">
              {t('damage.percent', { min: fmt(pct(result.min), lang), max: fmt(pct(result.max), lang) })}
            </p>
            <p className="font-bold text-accent-text">{koText()}</p>
            <div>
              <div className="relative h-4 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={t('damage.hpLabel')}>
                <div className="absolute inset-y-0 left-0 bg-emerald-500" style={{ width: `${100 - pct(result.max)}%` }} />
                <div className="absolute inset-y-0 bg-amber-400" style={{ left: `${100 - pct(result.max)}%`, width: `${pct(result.max) - pct(result.min)}%` }} />
              </div>
              <p className="mt-1 text-sm text-muted">{t('damage.points', { min: result.min, max: result.max, hp: result.defenderHp })}</p>
            </div>
            <ul className="flex flex-wrap gap-1.5 text-xs font-semibold">
              <li className="rounded-full bg-surface-2 px-2.5 py-1">{t(effKey(result.effectiveness))}</li>
              {result.stab && <li className="rounded-full bg-surface-2 px-2.5 py-1">{t('damage.stab')}</li>}
              <li className="rounded-full bg-surface-2 px-2.5 py-1">{t('damage.stats', { atk: result.attack, def: result.defense })}</li>
            </ul>
            <details>
              <summary className="cursor-pointer text-sm font-bold">{t('damage.rolls')}</summary>
              <p className="mt-1 font-mono text-sm break-words text-muted">{result.rolls.join(', ')}</p>
            </details>
          </div>
        )}
        <p className="mt-4 text-xs text-muted">{t('damage.limits')}</p>
      </section>

      {ranking.length > 0 && defender && (
        <section aria-labelledby={`${baseId}-ranking`} className="glass mt-4 rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={`${baseId}-ranking`} className="text-sm font-bold tracking-wide text-muted uppercase">
              {teamMoves.length && !showAll ? t('damage.rankingTeam') : t('damage.ranking', { name: displayName(defender, lang) })}
            </h2>
            {teamMoves.length > 0 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="rounded-xl border border-line px-3 py-1.5 text-xs font-bold hover:bg-surface-2">
                {showAll ? t('damage.showTeam') : t('damage.showAll')}
              </button>
            )}
          </div>
          <ol className="mt-3 grid gap-1.5">
            {ranking.map((r) => {
              const selected = r.slug === move?.slug;
              return (
                <li key={r.slug}>
                  <button
                    type="button"
                    onClick={() => update('m', r.slug)}
                    aria-pressed={selected}
                    className={`grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 rounded-2xl px-3 py-2 text-left hover:bg-surface-2 ${selected ? 'bg-surface-2 ring-2 ring-accent' : ''}`}
                  >
                    <DamageClassIcon value={r.info.damageClass} className="size-5" />
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{r.label}</span>
                      <span className="block text-xs text-muted">{koText(r.ko)}</span>
                    </span>
                    <span className="text-right font-mono text-sm font-bold tabular-nums">
                      {r.max === 0 ? '—' : `${fmt(Math.min(100, (r.min / r.hp) * 100), lang)}–${fmt(Math.min(100, (r.max / r.hp) * 100), lang)} %`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
