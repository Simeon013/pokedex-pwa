import { useEffect } from 'react';
import { ScrollRestoration, useLocation } from 'react-router';
import { AnimatedOutlet } from '@/components/AnimatedOutlet';
import { ErrorBoundary, OfflineBanner } from '@/components/Feedback';
import { Header } from '@/components/Header';
import { BottomNav } from '@/components/Navigation';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { useApplyTheme } from '@/hooks/useApplyTheme';
import { useT } from '@/i18n';
import { useHotkey } from '@/hooks/useHotkey';
import { useTrackListLocation } from '@/hooks/useBackToList';
import { useIndexStore } from '@/store/pokedexIndex';
import { useSettings } from '@/store/settings';
import { revealWhenReady } from '@/shell';

export default function Layout() {
  const t = useT();
  const resolved = useApplyTheme();
  const load = useIndexStore((s) => s.load);
  const location = useLocation();
  useTrackListLocation();

  useEffect(() => {
    void load();
  }, [load]);

  // Remplace l'instantané pré-rendu (s'il y en a un) dès que la page est prête.
  useEffect(revealWhenReady, []);

  // Touche S : bascule le mode shiny partout.
  const toggleShiny = useSettings((s) => s.toggleShiny);
  useHotkey('s', toggleShiny);

  return (
    <>
      <a
        href="#main"
        className="sr-only z-[80] rounded-xl bg-accent px-4 py-2 font-bold text-accent-fg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t('app.skipToContent')}
      </a>
      <Header resolvedTheme={resolved} />
      <main id="main" tabIndex={-1} className="pb-20 outline-none lg:pb-0">
        <ErrorBoundary resetKey={location.pathname}>
          <AnimatedOutlet />
        </ErrorBoundary>
      </main>
      <BottomNav />
      <OfflineBanner />
      <UpdatePrompt />
      <ScrollRestoration />
    </>
  );
}
