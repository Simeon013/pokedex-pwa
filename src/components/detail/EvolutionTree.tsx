/**
 * Arbre d'évolution animé. Chaque branche affiche ses conditions (niveau, objet, bonheur,
 * moment de la journée…) ; les embranchements multiples (Évoli) s'empilent.
 * Disposition horizontale sur grand écran, verticale sur mobile.
 */
import { m } from 'framer-motion';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { startSpriteFlight } from '../spriteFlight';
import { itemSpriteUrl } from '@/domain/abilitiesItems';
import { displayName } from '@/domain/filters';
import { chainRegions, countNodes, regionalVariants, regionOfForm, type FormRegion } from '@/domain/evolution';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { EvolutionCondition, EvolutionMethod, EvolutionNode } from '@/domain/models';
import { TYPE_COLORS, isTypeName } from '@/domain/typeChart';
import { ResourceName } from '@/hooks/useLocalizedName';
import { formatDexNumber, useLang, useT, type MessageKey } from '@/i18n';
import { useIndexStore } from '@/store/pokedexIndex';
import { PokemonImage } from '../PokemonImage';
import { TypeBadge } from '../TypeBadge';

function TypeName({ type }: { type: string }) {
  const t = useT();
  return <>{isTypeName(type) ? t(`types.${type}`) : type}</>;
}

/** Une condition, avec noms d'objets, lieux, capacités et espèces traduits. */
export function ConditionLabel({ c }: { c: EvolutionCondition }) {
  const t = useT();
  const parts = (key: MessageKey, slot: string, node: React.ReactNode) => {
    const [before = '', after = ''] = t(key, { [slot]: '\u0000' }).split('\u0000');
    return (
      <>
        {before}
        {node}
        {after}
      </>
    );
  };
  switch (c.kind) {
    case 'level':
      return <>{t('evo.level', { n: c.value })}</>;
    case 'item':
      return parts('evo.item', 'item', <ResourceName kind="item" slug={c.item} />);
    case 'held-item':
      return parts('evo.heldItem', 'item', <ResourceName kind="item" slug={c.item} />);
    case 'happiness':
      return <>{t('evo.happiness', { n: c.value })}</>;
    case 'affection':
      return <>{t('evo.affection', { n: c.value })}</>;
    case 'beauty':
      return <>{t('evo.beauty', { n: c.value })}</>;
    case 'time':
      return <>{t(`evo.${c.value}`)}</>;
    case 'known-move':
      return parts('evo.knownMove', 'move', <ResourceName kind="move" slug={c.move} />);
    case 'known-move-type':
      return parts('evo.knownMoveType', 'type', <TypeName type={c.type} />);
    case 'location':
      return parts('evo.location', 'location', <ResourceName kind="location" slug={c.location} />);
    case 'locations':
      return parts(
        'evo.location',
        'location',
        <>
          {c.locations.slice(0, 2).map((l, i) => (
            <Fragment key={l}>
              {i > 0 && ', '}
              <ResourceName kind="location" slug={l} />
            </Fragment>
          ))}
          {c.locations.length > 2 && ` +${c.locations.length - 2}`}
        </>,
      );
    case 'party-species':
      return parts('evo.partySpecies', 'species', <ResourceName kind="pokemon-species" slug={c.species} />);
    case 'party-type':
      return parts('evo.partyType', 'type', <TypeName type={c.type} />);
    case 'trade-species':
      return parts('evo.tradeSpecies', 'species', <ResourceName kind="pokemon-species" slug={c.species} />);
    case 'gender':
      return <>{t(c.value === 'female' ? 'evo.female' : 'evo.male')}</>;
    case 'rain':
      return <>{t('evo.rain')}</>;
    case 'upside-down':
      return <>{t('evo.upsideDown')}</>;
    case 'physical-stats':
      return <>{t(c.value === 'atk>def' ? 'evo.atkGtDef' : c.value === 'atk=def' ? 'evo.atkEqDef' : 'evo.atkLtDef')}</>;
    case 'trigger': {
      const key = `evo.trigger.${c.trigger}` as MessageKey;
      const label = t(key);
      return <>{label === key ? t('evo.trigger.other') : label}</>;
    }
  }
}

const ICON_PATHS: Partial<Record<EvolutionCondition['kind'] | 'trade' | 'day' | 'night', string>> = {
  level: 'M12 19V6m-6 6 6-6 6 6',
  happiness: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  affection: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  beauty: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
  day: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  night: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  'known-move': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  'known-move-type': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  location: 'M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zm0-13a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  locations: 'M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zm0-13a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  'party-species': 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-6 9a6 6 0 0 1 12 0M17 11a3 3 0 1 0 0-6m2 15a6 6 0 0 0-3-5.2',
  'party-type': 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-6 9a6 6 0 0 1 12 0M17 11a3 3 0 1 0 0-6m2 15a6 6 0 0 0-3-5.2',
  trade: 'M7 7h12l-3-3m3 3-3 3M17 17H5l3 3m-3-3 3-3',
  'trade-species': 'M7 7h12l-3-3m3 3-3 3M17 17H5l3 3m-3-3 3-3',
  rain: 'M7 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 0 1 17 15H7zm1 3-1 2m5-2-1 2m5-2-1 2',
  'upside-down': 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
  'physical-stats': 'M12 4v16M5 20h14M6 8l-3 6h6L6 8zm12 0-3 6h6l-3-6zM6 8h12',
  trigger: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z',
};

/** Pictogramme d'une condition : image de l'objet, symbole ♀/♂, ou icône. */
function ConditionIcon({ c }: { c: EvolutionCondition }) {
  const [failed, setFailed] = useState(false);
  if ((c.kind === 'item' || c.kind === 'held-item') && !failed) {
    return <img src={itemSpriteUrl(c.item)} alt="" width={24} height={24} className="-my-1 size-6 shrink-0 [image-rendering:pixelated]" onError={() => setFailed(true)} />;
  }
  if (c.kind === 'gender') return <span aria-hidden className="text-sm leading-none font-black">{c.value === 'female' ? '♀' : '♂'}</span>;
  const key = c.kind === 'time' ? (c.value === 'day' ? 'day' : 'night') : c.kind === 'trigger' && c.trigger === 'trade' ? 'trade' : c.kind;
  const d = ICON_PATHS[key as keyof typeof ICON_PATHS] ?? ICON_PATHS.trigger!;
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

function Methods({ methods }: { methods: EvolutionMethod[] }) {
  const t = useT();
  if (methods.length === 0) return null;
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      {methods.map((method, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="text-[10px] font-bold text-muted uppercase">{t('evo.or')}</span>}
          <ul className="flex flex-wrap justify-center gap-1">
            {method.conditions.map((c, j) => (
              <li key={j} className="flex items-center gap-1.5 rounded-2xl bg-surface-2 px-2.5 py-1 text-center text-xs font-semibold">
                <ConditionIcon c={c} />
                <span>
                  <ConditionLabel c={c} />
                </span>
              </li>
            ))}
          </ul>
        </Fragment>
      ))}
    </div>
  );
}

function Arrow({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 16" className={`h-4 w-12 rotate-90 text-muted md:rotate-0 ${className}`} aria-hidden>
      <m.path
        d="M2 8h40m-6-6 6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      />
    </svg>
  );
}

interface View {
  currentId: number;
  region: FormRegion | null;
  variants: ReadonlyMap<number, Partial<Record<FormRegion, number>>>;
}

function NodeCard({ node, view, depth }: { node: EvolutionNode; view: View; depth: number }) {
  const lang = useLang();
  const reduced = useReducedMotion();
  const regional = view.region ? view.variants.get(node.speciesId)?.[view.region] : undefined;
  const id = regional ?? node.speciesId;
  const entry = useIndexStore((s) => s.byId.get(id));
  const name = entry ? displayName(entry, lang) : node.slug;
  const current = id === view.currentId;
  const glow = TYPE_COLORS[entry?.types[0] ?? 'normal'].glow;
  // Au clic, l'image « vole » jusqu'à l'image principale de la fiche d'arrivée.
  const imageRef = useRef<HTMLDivElement>(null);
  const go = () => {
    if (!current && !reduced && imageRef.current) startSpriteFlight(id, imageRef.current);
  };
  return (
    <m.div
      initial={{ opacity: 0, scale: 0.85, y: 10 }}
      whileInView={{ opacity: 1, scale: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ type: 'spring', stiffness: 240, damping: 20, delay: depth * 0.18 }}
    >
      <Link
        to={`/pokemon/${id}`}
        onClick={go}
        aria-current={current ? 'page' : undefined}
        className={`group flex w-full max-w-32 flex-col items-center rounded-2xl p-2.5 text-center transition-colors ${
          current ? 'bg-surface-2 ring-2 ring-accent' : 'hover:bg-surface-2'
        }`}
      >
        <div className="relative grid size-20 place-items-center">
          <div className="absolute inset-2 rounded-full opacity-40 blur-lg" style={{ background: glow }} aria-hidden />
          <m.div
            key={id}
            ref={imageRef}
            initial={reduced ? false : { opacity: 0, scale: 0.6, rotate: -8 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            className="relative"
          >
            <PokemonImage id={id} alt="" size={80} className="size-20 transition-transform group-hover:scale-110" />
          </m.div>
        </div>
        <span className="mt-1 font-mono text-[11px] text-muted">{formatDexNumber(node.speciesId)}</span>
        <span className="text-sm leading-tight font-bold">{name}</span>
        {entry && (
          <span className="mt-1.5 flex flex-wrap justify-center gap-1">
            {entry.types.map((type) => (
              <TypeBadge key={type} type={type} />
            ))}
          </span>
        )}
      </Link>
    </m.div>
  );
}

/**
 * Disposition d'un nœud et de ses enfants :
 * - chaîne ou 2 branches : flèches horizontales sur grand écran, verticales sur mobile ;
 * - 3 branches ou plus (Évoli, Debugant…) : une flèche commune puis une grille de tuiles,
 *   chaque tuile montrant l'évolution et sa condition (sur mobile dès 2 branches).
 */
function Branch({ node, view, depth }: { node: EvolutionNode; view: View; depth: number }) {
  const count = node.children.length;
  const tiles = count > 2;
  const branching = count > 1;
  // Tuile : la condition d'abord, puis l'évolution qu'elle donne (et ses propres évolutions).
  const tileClass = 'flex-col justify-start rounded-2xl bg-surface p-2';
  return (
    <div className={`flex flex-col items-center gap-3 ${tiles ? '' : 'md:flex-row md:justify-center'}`}>
      <NodeCard node={node} view={view} depth={depth} />
      {branching && <Arrow className={tiles ? 'md:rotate-90' : 'md:hidden'} />}
      {count > 0 && (
        <div
          className={
            tiles
              ? 'grid w-full grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4'
              : branching
                ? 'grid w-full grid-cols-2 gap-3 md:flex md:w-auto md:flex-col'
                : 'flex flex-col gap-3'
          }
        >
          {node.children.map((child) => (
            <div
              key={child.speciesId}
              className={`flex min-w-0 items-center gap-2 ${
                tiles ? tileClass : branching ? `${tileClass} md:flex-row md:gap-3 md:bg-transparent md:p-0` : 'flex-col md:flex-row md:gap-3'
              }`}
            >
              <div className="flex max-w-full flex-col items-center gap-1.5 md:max-w-56">
                {!tiles && <Arrow className={branching ? 'hidden md:block' : ''} />}
                <Methods methods={child.methods} />
              </div>
              <Branch node={child} view={view} depth={depth + 1} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function EvolutionTree({ root, currentSpeciesId, currentId = currentSpeciesId }: { root: EvolutionNode; currentSpeciesId: number; currentId?: number }) {
  const t = useT();
  const entries = useIndexStore((s) => s.index?.entries);
  const variants = useMemo(() => regionalVariants(entries ?? []), [entries]);
  const regions = useMemo(() => chainRegions(root, variants), [root, variants]);
  const [region, setRegion] = useState<FormRegion | null>(null);
  // Sur la fiche d'une forme régionale, l'arbre montre d'emblée les formes de sa région.
  useEffect(() => setRegion(regionOfForm(currentId, variants)), [currentId, variants]);
  if (countNodes(root) === 1) return <p className="text-sm text-muted">{t('detail.noEvolution')}</p>;
  const view: View = { currentId, region, variants };
  return (
    <div>
      {regions.length > 0 && (
        <div role="group" aria-label={t('evo.formsLabel')} className="mb-4 flex flex-wrap items-center justify-center gap-1.5">
          <span className="mr-1 text-xs font-semibold text-muted">{t('evo.formsLabel')}</span>
          {[null, ...regions].map((r) => (
            <button
              key={r ?? 'base'}
              type="button"
              aria-pressed={region === r}
              onClick={() => setRegion(r)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${region === r ? 'border-accent bg-accent text-accent-fg' : 'border-line bg-surface hover:bg-surface-2'}`}
            >
              {r ? t(`regions.${r}`) : t('evo.baseForms')}
            </button>
          ))}
        </div>
      )}
      <div className="-mx-2 overflow-x-auto px-2 pb-2">
        <div className="mx-auto w-full md:w-max md:min-w-full">
          <Branch node={root} view={view} depth={0} />
        </div>
      </div>
    </div>
  );
}
