/** Bouton « Ajouter à l'équipe » de la fiche, avec retour (ajouté, équipe complète). */
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { TEAM_SIZE } from '@/domain/team';
import { useT } from '@/i18n';
import { useActiveTeam, useTeams } from '@/store/teams';
import { TeamIcon } from './TeamIcon';

export function AddToTeamButton({ id }: { id: number }) {
  const t = useT();
  const team = useActiveTeam();
  const addMember = useTeams((s) => s.addMember);
  const teamsCount = useTeams((s) => s.teams.length);
  const [status, setStatus] = useState<'idle' | 'added' | 'full'>('idle');
  const full = (team?.members.length ?? 0) >= TEAM_SIZE;

  useEffect(() => setStatus('idle'), [id]);

  return (
    <>
      <button
        type="button"
        onClick={() => setStatus(addMember(id, t('team.defaultName', { n: teamsCount + 1 })) ? 'added' : 'full')}
        disabled={full && status !== 'added'}
        className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-fg hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-muted"
      >
        <TeamIcon />
        {full && status !== 'added' ? t('team.full') : t('team.addThis')}
      </button>
      <span role="status" className="text-xs text-muted">
        {status === 'added' && team && (
          <>
            {t('team.added', { name: team.name, n: team.members.length, max: TEAM_SIZE })}{' '}
            <Link to="/team" className="font-semibold text-fg underline">
              {t('team.open')}
            </Link>
          </>
        )}
        {status === 'full' && t('team.fullHint')}
      </span>
    </>
  );
}
