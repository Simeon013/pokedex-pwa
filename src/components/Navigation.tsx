/** Liens principaux : barre d'en-tête sur grand écran, barre d'onglets en bas sur mobile. */
import { NavLink } from 'react-router';
import { useT, type MessageKey } from '@/i18n';

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const NAV_ITEMS: Array<{ to: string; key: MessageKey; end?: boolean; icon: React.ReactNode; desktopOnly?: boolean }> = [
  { to: '/', key: 'nav.home', end: true, icon: <path {...stroke} d="M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-5h4v5" /> },
  {
    to: '/pokedex',
    key: 'nav.pokedex',
    icon: (
      <g {...stroke}>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h6m6 0h6" />
        <circle cx="12" cy="12" r="3" />
      </g>
    ),
  },
  {
    to: '/collection',
    key: 'nav.collection',
    icon: <path {...stroke} d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8.2 3.4 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.6 0 5.5 3.7 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" />,
  },
  {
    to: '/team',
    key: 'nav.team',
    icon: (
      <g {...stroke} strokeWidth={1.8}>
        <circle cx="12" cy="6.6" r="4.4" />
        <circle cx="6.4" cy="16.6" r="4.4" />
        <circle cx="17.6" cy="16.6" r="4.4" />
        <path d="M7.6 6.6h2.8m3.2 0h2.8M2 16.6h2.8m3.2 0H10.8M13.2 16.6H16m3.2 0H22" />
      </g>
    ),
  },
  {
    to: '/quiz',
    key: 'nav.quiz',
    desktopOnly: true,
    icon: <path {...stroke} d="M9.1 9a3 3 0 1 1 4.2 2.7c-.8.4-1.3 1.2-1.3 2.1V15M12 18.5v.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z" />,
  },
  {
    to: '/damage',
    key: 'nav.damage',
    desktopOnly: true,
    icon: <path {...stroke} d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  },
  {
    to: '/compare',
    key: 'nav.compare',
    icon: (
      <g {...stroke}>
        <path d="M12 3l9 5v8l-9 5-9-5V8z" />
        <path d="M12 8l4 2.5v3.5L12 16.5 8 14v-3.5z" />
      </g>
    ),
  },
  {
    to: '/settings',
    key: 'nav.settings',
    icon: (
      <g {...stroke}>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
      </g>
    ),
  },
];

/** Une fiche Pokémon appartient à l'onglet Pokédex. */
const pokedexActive = (to: string) => to === '/pokedex' && /\/pokemon\//.test(window.location.pathname);

export function DesktopNav() {
  const t = useT();
  return (
    <nav aria-label={t('nav.main')} className="hidden lg:block">
      <ul className="flex gap-1">
        {NAV_ITEMS.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `rounded-xl px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${isActive || pokedexActive(item.to) ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg'}`
              }
            >
              {t(item.key)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function BottomNav() {
  const t = useT();
  return (
    <nav aria-label={t('nav.main')} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-6">
        {NAV_ITEMS.filter((item) => !item.desktopOnly).map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold transition-colors ${isActive || pokedexActive(item.to) ? 'text-accent-text' : 'text-muted hover:text-fg'}`
              }
            >
              <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
                {item.icon}
              </svg>
              <span className="max-w-full truncate px-0.5">{t(item.key)}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
