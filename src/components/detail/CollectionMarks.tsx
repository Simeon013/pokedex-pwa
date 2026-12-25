/** Boutons « Ma collection » de la fiche : vu, capturé, shiny obtenu ; liens vers le comparateur et l'équipe. */
import { Link } from 'react-router';
import { useT } from '@/i18n';
import { useCollection, type CollectionList } from '@/store/collection';
import { SparkleIcon } from '../Sparkles';
import { AddToTeamButton } from '../team/AddToTeamButton';

const MARKS: Array<{ list: Exclude<CollectionList, 'favorites'>; key: 'collection.markSeen' | 'collection.markCaught' | 'collection.markShiny' }> = [
  { list: 'seen', key: 'collection.markSeen' },
  { list: 'caught', key: 'collection.markCaught' },
  { list: 'shinyFound', key: 'collection.markShiny' },
];

const icons = {
  seen: <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />,
  caught: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h6m6 0h6" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
};

export function CollectionMarks({ id }: { id: number }) {
  const t = useT();
  const seen = useCollection((s) => s.seen.includes(id));
  const caught = useCollection((s) => s.caught.includes(id));
  const shinyFound = useCollection((s) => s.shinyFound.includes(id));
  const toggle = useCollection((s) => s.toggle);
  const state = { seen, caught, shinyFound };

  return (
    <div className="mt-5 flex flex-wrap items-center gap-2">
      <div role="group" aria-label={t('collection.mark')} className="flex flex-wrap gap-2">
        {MARKS.map(({ list, key }) => {
          const on = state[list];
          return (
            <button
              key={list}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(list, id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                on ? 'border-transparent bg-fg text-bg' : 'border-line bg-surface text-fg hover:bg-surface-2'
              }`}
            >
              {list === 'shinyFound' ? (
                <SparkleIcon className="size-4" filled={on} />
              ) : (
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {icons[list]}
                </svg>
              )}
              {t(key)}
            </button>
          );
        })}
      </div>
      <Link
        to={`/compare?ids=${id}`}
        className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-fg hover:bg-surface-2"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <path d="M12 3l9 5v8l-9 5-9-5V8z" />
          <path d="M12 8l4 2.5v3.5L12 16.5 8 14v-3.5z" />
        </svg>
        {t('compare.compareThis')}
      </Link>
      <Link
        to={`/damage?a=${id}`}
        className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-fg hover:bg-surface-2"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
        </svg>
        {t('damage.calcThis')}
      </Link>
      <AddToTeamButton id={id} />
    </div>
  );
}
