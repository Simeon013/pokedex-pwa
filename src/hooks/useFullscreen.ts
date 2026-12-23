import { useEffect, useState } from 'react';

/** Plein écran pris en charge (absent sur iPhone, hors vidéo). */
export const fullscreenSupported = typeof document !== 'undefined' && !!document.fullscreenEnabled;

/** Demande le plein écran ; doit être appelé pendant un geste de l'utilisateur. Sans effet si refusé. */
export function enterFullscreen(): void {
  if (!fullscreenSupported || document.fullscreenElement) return;
  document.documentElement.requestFullscreen?.().catch(() => undefined);
}

export function exitFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
}

/** État du plein écran, suivi via `fullscreenchange` (Échap du navigateur compris). */
export function useFullscreen() {
  const [active, setActive] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement);
  useEffect(() => {
    const sync = () => setActive(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggle = () => (document.fullscreenElement ? exitFullscreen() : enterFullscreen());
  return { active, toggle, supported: fullscreenSupported };
}
