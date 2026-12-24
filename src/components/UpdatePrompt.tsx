/** Bandeau du service worker : nouvelle version disponible, ou application prête hors ligne. */
import { AnimatePresence, m } from 'framer-motion';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useT } from '@/i18n';

export function UpdatePrompt() {
  const t = useT();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Vérifie les mises à jour toutes les heures pour une application laissée ouverte.
      if (registration) setInterval(() => void registration.update(), 60 * 60 * 1000);
    },
  });
  const close = () => {
    setNeedRefresh(false);
    setOfflineReady(false);
  };
  const show = needRefresh || offlineReady;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[75] flex justify-center px-4 lg:bottom-4" aria-live="polite">
      <AnimatePresence>
        {show && (
          <m.div
            role="status"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="glass glass-blur pointer-events-auto flex items-center gap-3 rounded-2xl py-2 pr-2 pl-4 text-sm shadow-xl"
          >
            <span>{needRefresh ? t('pwa.updateReady') : t('pwa.offlineReady')}</span>
            {needRefresh && (
              <button type="button" onClick={() => void updateServiceWorker(true)} className="rounded-xl bg-accent px-3 py-1.5 font-bold text-accent-fg">
                {t('pwa.reload')}
              </button>
            )}
            <button type="button" onClick={close} className="rounded-xl px-3 py-1.5 font-semibold text-muted hover:text-fg">
              {t('pwa.dismiss')}
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
