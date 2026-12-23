/**
 * Invite d'installation : l'événement `beforeinstallprompt` (Chrome, Edge, Android) est capturé dès le
 * démarrage pour être déclenché plus tard depuis les réglages. Safari n'a pas d'API : on affiche la marche à suivre.
 */
import { create } from 'zustand';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallState {
  event: BeforeInstallPromptEvent | null;
  installed: boolean;
  install: () => Promise<boolean>;
}

const standalone = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export const useInstall = create<InstallState>((set, get) => ({
  event: null,
  installed: standalone(),
  install: async () => {
    const e = get().event;
    if (!e) return false;
    await e.prompt();
    const { outcome } = await e.userChoice;
    set({ event: null, installed: outcome === 'accepted' });
    return outcome === 'accepted';
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    useInstall.setState({ event: e as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => useInstall.setState({ event: null, installed: true }));
}
