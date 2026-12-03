/**
 * Retour à la liste depuis une fiche.
 *
 * La liste mémorise sa position dans l'historique (`history.state.idx`, fourni par React Router).
 * Si on y est passé dans cette session, on remonte l'historique d'autant de pas (même après
 * plusieurs fiches suivantes/précédentes) : recherche, filtres et défilement sont retrouvés.
 * Sinon (lien direct, rechargement), on ouvre simplement la liste.
 */
import { useCallback, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';

let listIdx: number | null = null;

const currentIdx = (): number | null => {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' ? idx : null;
};

/** À appeler dans la mise en page : enregistre la position de la liste à chaque passage. */
export function useTrackListLocation() {
  const location = useLocation();
  useEffect(() => {
    if (location.pathname === '/pokedex' || location.pathname === '/') listIdx = currentIdx();
  }, [location]);
}

export function useBackToList() {
  const navigate = useNavigate();
  return useCallback(() => {
    const here = currentIdx();
    if (listIdx !== null && here !== null && listIdx < here) void navigate(listIdx - here);
    else void navigate('/pokedex');
  }, [navigate]);
}

/** Pour les tests. */
export function resetListLocation() {
  listIdx = null;
}
