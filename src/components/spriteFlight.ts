/**
 * Vol d'une image d'évolution vers l'image principale de la fiche suivante.
 * Au clic, l'arbre note la position de l'image à l'écran ; la fiche d'arrivée, une fois montée
 * et remontée en haut de page, anime son image depuis cette position (Web Animations, FLIP).
 */
interface Flight {
  id: number;
  rect: DOMRect;
  at: number;
}

let pending: Flight | null = null;

export function startSpriteFlight(id: number, el: Element): void {
  pending = { id, rect: el.getBoundingClientRect(), at: performance.now() };
}

/** Anime `el` depuis la position notée pour ce Pokémon (si le clic date de moins d'une seconde). */
export function landSpriteFlight(id: number, el: HTMLElement): void {
  const f = pending;
  if (!f || f.id !== id || performance.now() - f.at > 1000) return;
  pending = null;
  // Après le défilement en haut de page (effet de la fiche) : mesure au cadre suivant. D'ici là,
  // l'image reste cachée (sinon elle apparaîtrait un instant à sa place finale).
  el.style.visibility = 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.style.visibility = '';
    const to = el.getBoundingClientRect();
    if (!to.width) return;
    const dx = f.rect.left + f.rect.width / 2 - (to.left + to.width / 2);
    const dy = f.rect.top + f.rect.height / 2 - (to.top + to.height / 2);
    const s = f.rect.width / to.width;
    el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${s})` }, { transform: 'none' }], {
      duration: 650,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    });
  }));
}
