/**
 * Moteur d'animation de Framer Motion (domMax : animations, gestes, layout), chargé à part :
 * il n'est plus sur le chemin critique du premier affichage. Les composants `m` s'affichent
 * dans leur état initial puis s'animent dès que ce module est arrivé.
 */
export { domMax as default } from 'framer-motion';
