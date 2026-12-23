/**
 * Coquille pré-rendue (voir scripts/prerender-shells.mjs et index.html).
 *
 * Pour l'accueil, la liste et les fiches, `index.html` contient un instantané HTML de la page
 * dans son état initial : il s'affiche dès la réception du HTML, sans attendre le JavaScript.
 * L'application démarre pendant ce temps dans `#root`, masqué, puis prend la place de
 * l'instantané quand son image principale est affichée : l'échange est invisible.
 */
const MAX_WAIT_MS = 2500;

export function hasShell(): boolean {
  return !!document.getElementById('shell')?.firstChild;
}

let revealed = false;

/** Retire l'instantané et montre l'application. */
export function revealApp(): void {
  if (revealed) return;
  revealed = true;
  document.getElementById('shell')?.remove();
  const root = document.getElementById('root');
  if (root) root.style.cssText = '';
}

/** Images principales de la page (chargées en priorité) toutes affichées dans l'application ? */
function mainImagesShown(): boolean {
  const imgs = document.querySelectorAll<HTMLImageElement>('#root main img[fetchpriority="high"]');
  if (!imgs.length) return false;
  return [...imgs].every((img) => img.complete && img.naturalWidth > 0 && fullyOpaque(img));
}

/** Images de l'instantané décodées, donc peintes (elles s'affichent sans fondu). */
let shellDecoded = false;
function watchShellImages(): void {
  const imgs = [...document.querySelectorAll<HTMLImageElement>('#shell img[fetchpriority="high"]')];
  void Promise.all(imgs.map((img) => img.decode().catch(() => undefined))).then(() => (shellDecoded = true));
}
function shellImagesShown(): boolean {
  return shellDecoded;
}

/** L'élément et ses parents ont fini leur fondu d'apparition. */
function fullyOpaque(el: Element | null): boolean {
  for (; el && el.id !== 'root'; el = el.parentElement) {
    if (Number(getComputedStyle(el).opacity) < 0.99) return false;
  }
  return true;
}

/** À appeler une fois l'application montée : échange dès qu'elle est prête, au plus tard après 2,5 s. */
export function revealWhenReady(): void {
  if (revealed) return;
  if (!hasShell()) return revealApp();
  const started = performance.now();
  watchShellImages();
  const tick = () => {
    if (revealed) return;
    if ((shellImagesShown() && mainImagesShown()) || performance.now() - started > MAX_WAIT_MS) {
      // Deux images de plus : l'image de l'instantané est peinte avant l'échange (c'est elle
      // le « plus grand élément affiché »), et le fondu de celle de l'app est terminé.
      requestAnimationFrame(() => requestAnimationFrame(revealApp));
      return;
    }
    requestAnimationFrame(tick);
  };
  tick();
}
