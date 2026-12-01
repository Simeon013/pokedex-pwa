/**
 * Transitions de page. La page sortante reste montée le temps de son animation de sortie
 * (AnimatePresence, mode « popLayout ») : c'est ce qui permet à Framer Motion d'animer un
 * `layoutId` commun entre deux pages — le sprite d'une carte qui « vole » jusqu'à la fiche.
 */
import { AnimatePresence, m } from 'framer-motion';
import { useState } from 'react';
import { useLocation, useOutlet } from 'react-router';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Fige le contenu de la route au montage : la page sortante garde son propre contenu. */
function FrozenOutlet() {
  const outlet = useOutlet();
  const [frozen] = useState(outlet);
  return frozen;
}

export function AnimatedOutlet() {
  const location = useLocation();
  const reduced = useReducedMotion();
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <m.div
        key={location.pathname}
        initial={{ opacity: 0, y: reduced ? 0 : 12 }}
        animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } }}
        exit={{ opacity: 0, transition: { duration: 0.18 } }}
      >
        <FrozenOutlet />
      </m.div>
    </AnimatePresence>
  );
}
