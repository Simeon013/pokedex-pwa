/**
 * Équipes : jusqu'à 6 Pokémon et 4 attaques chacun, plusieurs équipes enregistrées,
 * analyse des faiblesses communes et de la couverture offensive, partage par lien
 * (`/team?t=25:thunderbolt.surf,6&n=Nom`).
 */
import { useEffect, useId, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { loadAbilitiesItems, loadMovesTable } from '@/api/queries';
import type { AbilitiesItemsTable } from '@/domain/abilitiesItems';
import { PokemonImage } from '@/components/PokemonImage';
import { PokemonPicker } from '@/components/PokemonPicker';
import { MemberCard } from '@/components/team/MemberCard';
import { Coverage, DefenseTable, Warnings } from '@/components/team/TeamAnalysis';
import { displayName } from '@/domain/filters';
import type { MovesTable } from '@/domain/moves';
import { attackTypes, decodeTeam, encodeTeam, TEAM_SIZE, teamCoverage, teamDefense, teamWarnings, type TeamMember } from '@/domain/team';
import { useLang, useT } from '@/i18n';
import { useIndexStore } from '@/store/pokedexIndex';
import { useActiveTeam, useTeams } from '@/store/teams';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const NO_MEMBERS: TeamMember[] = [];

/** Vrai une fois les équipes relues depuis IndexedDB (évite d'afficher « aucune équipe » trop tôt). */
function useTeamsHydrated(): boolean {
  const [done, setDone] = useState(() => useTeams.persist.hasHydrated());
  useEffect(() => {
    if (done) return;
    const unsub = useTeams.persist.onFinishHydration(() => setDone(true));
    if (useTeams.persist.hasHydrated()) setDone(true);
    return unsub;
  }, [done]);
  return done;
}

function SharedBanner({ members, name, onImport, onDismiss }: { members: TeamMember[]; name: string; onImport: () => void; onDismiss: () => void }) {
  const t = useT();
  return (
    <section aria-labelledby="shared-title" className="glass mt-5 flex flex-wrap items-center gap-4 rounded-3xl p-4">
      <div className="min-w-0 flex-1">
        <h2 id="shared-title" className="font-bold">
          {t('team.sharedTitle', { name })}
        </h2>
        <div className="mt-1 flex -space-x-2">
          {members.map((m, i) => (
            <PokemonImage key={`${m.id}-${i}`} id={m.id} alt="" size={40} className="size-10" />
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={onImport} className="rounded-xl bg-accent px-4 py-2 text-sm font-bold text-accent-fg">
          {t('team.import')}
        </button>
        <button type="button" onClick={onDismiss} className="rounded-xl border border-line px-4 py-2 text-sm font-bold hover:bg-surface-2">
          {t('team.ignore')}
        </button>
      </div>
    </section>
  );
}

export default function TeamPage() {
  const t = useT();
  useDocumentTitle(t('team.title'));
  const lang = useLang();
  const hydrated = useTeamsHydrated();
  const [params, setParams] = useSearchParams();
  const byId = useIndexStore((s) => s.byId);
  const teams = useTeams((s) => s.teams);
  const store = useTeams.getState;
  const team = useActiveTeam();
  const members = team?.members ?? NO_MEMBERS;
  const [table, setTable] = useState<MovesTable | null>(null);
  const [notice, setNotice] = useState('');
  const selectId = useId();
  const nameId = useId();

  const [extras, setExtras] = useState<AbilitiesItemsTable | null>(null);
  useEffect(() => {
    loadMovesTable().then(setTable, () => undefined);
    loadAbilitiesItems().then(setExtras, () => undefined);
  }, []);

  const shared = useMemo(() => decodeTeam(params.get('t')), [params]);
  const sharedName = params.get('n')?.slice(0, 40) || t('team.sharedDefault');
  const clearShared = () => setParams({}, { replace: true });

  const defaultName = () => t('team.defaultName', { n: teams.length + 1 });
  const names = members.map((m) => {
    const e = byId.get(m.id);
    return e ? displayName(e, lang) : `#${m.id}`;
  });
  const memberTypes = members.map((m) => byId.get(m.id)?.types ?? []);
  const defense = useMemo(() => teamDefense(members.map((m, i) => ({ types: memberTypes[i] ?? [], ability: m.ability, item: m.item }))), [members, byId]);
  const coverage = useMemo(
    () => teamCoverage(members.map((m, i) => ({ types: attackTypes(memberTypes[i] ?? [], m.moves, table?.moves ?? null, m.ability), ability: m.ability }))),
    [members, byId, table],
  );
  const warnings = useMemo(() => teamWarnings(defense, coverage, members.length), [defense, coverage, members.length]);

  const share = async () => {
    if (!team) return;
    const url = `${window.location.origin}${import.meta.env.BASE_URL}team?t=${encodeURIComponent(encodeTeam(team.members))}&n=${encodeURIComponent(team.name)}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: team.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setNotice(t('team.linkCopied'));
    } catch {
      setNotice(url);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 pb-16 sm:px-6">
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{t('team.title')}</h1>
      <p className="mt-1 text-muted">{t('team.subtitle')}</p>

      {shared.length > 0 && (
        <SharedBanner
          members={shared}
          name={sharedName}
          onDismiss={clearShared}
          onImport={() => {
            store().create(sharedName, shared);
            clearShared();
          }}
        />
      )}

      {!hydrated ? (
        <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden>
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="shimmer h-64 rounded-3xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-end gap-2">
            {teams.length > 1 && team && (
              <div className="grid gap-1">
                <label htmlFor={selectId} className="text-xs font-semibold text-muted">
                  {t('team.choose')}
                </label>
                <select id={selectId} value={team.id} onChange={(e) => store().select(e.target.value)} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm font-semibold">
                  {teams.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} ({x.members.length}/{TEAM_SIZE})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {team && (
              <div className="grid gap-1">
                <label htmlFor={nameId} className="text-xs font-semibold text-muted">
                  {t('team.name')}
                </label>
                <input
                  key={team.id}
                  id={nameId}
                  defaultValue={team.name}
                  maxLength={40}
                  onBlur={(e) => store().rename(team.id, e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  className="h-10 w-52 rounded-xl border border-line bg-surface px-3 text-sm font-semibold outline-none focus:border-accent"
                />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => store().create(defaultName())} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm font-bold hover:bg-surface-2">
                {t('team.new')}
              </button>
              {team && members.length > 0 && (
                <button type="button" onClick={share} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm font-bold hover:bg-surface-2">
                  {t('team.share')}
                </button>
              )}
              {team && (
                <button
                  type="button"
                  onClick={() => window.confirm(t('team.confirmDelete', { name: team.name })) && store().remove(team.id)}
                  className="h-10 rounded-xl border border-line bg-surface px-3 text-sm font-bold text-red-700 hover:bg-surface-2 dark:text-red-300"
                >
                  {t('team.delete')}
                </button>
              )}
            </div>
          </div>
          <p role="status" className="mt-2 min-h-5 text-sm break-all text-muted">
            {notice}
          </p>

          <div className="mt-2 max-w-xl">
            {members.length < TEAM_SIZE ? (
              <PokemonPicker
                label={t('team.addLabel')}
                placeholder={`${t('team.add')} : ${t('search.placeholder')}`}
                onPick={(e) => {
                  store().addMember(e.id, defaultName());
                  setNotice('');
                }}
              />
            ) : (
              <p className="text-sm font-semibold text-muted">{t('team.fullHint')}</p>
            )}
          </div>

          {members.length === 0 ? (
            <div className="glass mt-6 rounded-[2rem] p-10 text-center">
              <p className="font-semibold">{t('team.empty')}</p>
              <p className="mt-1 text-sm text-muted">{t('team.emptyHint')}</p>
            </div>
          ) : (
            <>
              <ul className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label={t('team.members', { n: members.length, max: TEAM_SIZE })}>
                {members.map((m, i) => (
                  <MemberCard
                    key={`${m.id}-${i}`}
                    member={m}
                    index={i}
                    count={members.length}
                    entry={byId.get(m.id)}
                    table={table}
                    extras={extras}
                    onMove={(slot, move) => team && store().setMove(team.id, i, slot, move)}
                    onExtra={(field, slug) => team && store().setExtra(team.id, i, field, slug)}
                    onShift={(delta) => team && store().moveMember(team.id, i, delta)}
                    onRemove={() => team && store().removeMember(team.id, i)}
                  />
                ))}
              </ul>

              <section aria-labelledby="warnings-title" className="glass mt-6 rounded-3xl p-5 sm:p-6">
                <h2 id="warnings-title" className="mb-3 text-lg font-bold tracking-tight">
                  {t('team.analysis')}
                </h2>
                <Warnings warnings={warnings} />
              </section>

              <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                <section aria-labelledby="defense-title" className="glass rounded-3xl p-5 sm:p-6">
                  <h2 id="defense-title" className="text-lg font-bold tracking-tight">
                    {t('team.defense')}
                  </h2>
                  <p className="mt-1 mb-3 text-sm text-muted">{t('team.defenseHint')}</p>
                  <DefenseTable
                    rows={defense}
                    members={members.map((m, i) => {
                      const a = m.ability ? extras?.abilities[m.ability] : undefined;
                      const it = m.item ? extras?.items[m.item] : undefined;
                      return { id: m.id, name: names[i]!, ability: a ? (a.names[lang] ?? a.names.en) : m.ability, item: it ? (it.names[lang] ?? it.names.en) : m.item };
                    })}
                  />
                </section>
                <section aria-labelledby="coverage-title" className="glass rounded-3xl p-5 sm:p-6">
                  <h2 id="coverage-title" className="text-lg font-bold tracking-tight">
                    {t('team.coverage')}
                  </h2>
                  <p className="mt-1 mb-3 text-sm text-muted">{t('team.coverageHint')}</p>
                  <Coverage cells={coverage} names={names} />
                </section>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
