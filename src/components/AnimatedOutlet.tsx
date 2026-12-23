/**
 * Transitions de page. La page sortante reste montée le temps de son animation de sortie
 * (AnimatePresence, mode « popLayout ») : c'est ce qui permet à Framer Motion d'animer un
 * `layoutId` commun entre deux pages — le sprite d'une carte qui « vole » jusqu'à la fiche.
 */
import { AnimatePresence, m } from 'framer-motion';
import { useRef } from 'react';
import { useLocation, useOutlet } from 'react-router';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Fige le contenu de la route : la page sortante garde son propre contenu pendant sa sortie.
 * Tant que l'URL reste sous la même clé de transition (mode présentation), le contenu suit l'URL.
 */
function FrozenOutlet({ transition }: { transition: string }) {
  const outlet = useOutlet();
  const { pathname } = useLocation();
  const last = useRef(outlet);
  if (transitionKey(pathname) === transition) last.current = outlet;
  return last.current;
}

/**
 * Clé de transition. Le mode présentation anime lui-même le passage d'un Pokémon à l'autre :
 * il garde une seule instance (sinon la diapositive sortante, encore montée, réagirait aussi
 * aux flèches du clavier).
 */
export function transitionKey(pathname: string): string {
  return pathname.startsWith('/present/') ? '/present' : pathname;
}

export function AnimatedOutlet() {
  const location = useLocation();
  const reduced = useReducedMotion();
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <m.div
        key={transitionKey(location.pathname)}
        initial={{ opacity: 0, y: reduced ? 0 : 12 }}
        animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } }}
        exit={{ opacity: 0, transition: { duration: 0.18 } }}
      >
        <FrozenOutlet transition={transitionKey(location.pathname)} />
      </m.div>
    </AnimatePresence>
  );
}
