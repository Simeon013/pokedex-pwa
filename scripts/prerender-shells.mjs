/**
 * Pré-rendu des instantanés de démarrage (« coquilles ») dans dist/index.html.
 *
 * Usage : node scripts/prerender-shells.mjs   (lancé par `npm run build`)
 *
 * Le build est servi localement, puis Chromium (Playwright) affiche trois pages dans leur
 * état initial et en copie le HTML dans des <template> de index.html :
 *  - accueil et fiche : données bloquées → état de chargement (squelettes + artwork),
 *    l'image est ensuite adaptée au bon Pokémon par le script de index.html ;
 *  - liste : index local chargé → premières cartes réelles (identiques pour tout le monde).
 * La fiche est capturée sur le n° 9999, remplacé au chargement par le vrai numéro.
 *
 * Sans Chromium disponible (certains hébergeurs), le build continue sans instantanés.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { preview } from 'vite';

const dist = join(import.meta.dirname, '..', 'dist');
const indexFile = join(dist, 'index.html');

/** Requêtes laissées en attente (ni réponse ni erreur) : la page reste dans son état de chargement. */
const hang = () => new Promise(() => {});

const SHELLS = [
  { name: 'home', path: '', block: ['**/data/index.json', 'https://pokeapi.co/**', '**/PokeAPI/api-data/**'], ready: 'main section img' },
  { name: 'list', path: 'pokedex', block: ['https://pokeapi.co/**'], ready: 'main [role=listitem] img' },
  { name: 'detail', path: 'pokemon/9999', block: ['**/data/index.json', 'https://pokeapi.co/**', '**/PokeAPI/api-data/**'], ready: '[data-sprite-stage] img' },
];

async function main() {
  let chromium;
  try {
    ({ chromium } = await import('@playwright/test'));
  } catch {
    console.warn('⚠ Playwright absent : build sans instantanés pré-rendus.');
    return;
  }
  let browser;
  try {
    browser = await chromium.launch();
  } catch (err) {
    console.warn('⚠ Chromium indisponible : build sans instantanés pré-rendus.\n ', String(err).split('\n')[0]);
    return;
  }

  const server = await preview({ preview: { port: 0, open: false }, logLevel: 'silent' });
  const url = server.resolvedUrls.local[0];
  const templates = [];
  try {
    for (const shell of SHELLS) {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, locale: 'fr-FR', serviceWorkers: 'block', reducedMotion: 'no-preference' });
      const page = await ctx.newPage();
      for (const pattern of shell.block) await page.route(pattern, hang);
      // Les images ne sont pas utiles à l'instantané (le navigateur de l'utilisateur les chargera).
      await page.route(/wsrv\.nl|\/PokeAPI\/sprites\//, hang);
      await page.goto(url + shell.path);
      await page.locator(shell.ready).first().waitFor({ state: 'attached', timeout: 30_000 });
      await page.waitForTimeout(2500); // fin des animations d'apparition
      const html = await page.evaluate(() => {
        const root = document.getElementById('root');
        // Images : affichées d'emblée (pas de fondu dans un instantané statique).
        root.querySelectorAll('img').forEach((img) => {
          img.classList.replace('opacity-0', 'opacity-100');
          img.removeAttribute('loading');
          // Décodage synchrone : l'image de l'instantané est peinte dès son arrivée.
          img.removeAttribute('decoding');
        });
        // Apparition en cascade des cartes : pas dans un instantané (elle part d'une opacité nulle,
        // et une image peinte invisible ne compte pas comme affichage principal, LCP).
        root.querySelectorAll('.card-appear').forEach((el) => {
          el.classList.remove('card-appear');
          el.style.removeProperty('animation-delay');
        });
        // Grille virtualisée : positions calculées en JS pour une largeur donnée → grille CSS adaptative.
        const list = root.querySelector('[role=list]');
        if (list) {
          const items = [...list.querySelectorAll('[role=listitem]')].slice(0, 8);
          const grid = document.createElement('div');
          grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(min(168px,calc(50% - 7px)),1fr));grid-auto-rows:248px;gap:14px';
          grid.append(...items);
          list.replaceChildren(grid);
          list.style.height = '';
        }
        // Pas d'identifiants en double avec l'application qui démarre derrière : ceux des SVG
        // (dégradés, masques, référencés par url(#…)) sont renommés, les autres retirés.
        const renamed = new Map();
        root.querySelectorAll('[id]').forEach((el) => {
          if (el.closest('svg')) {
            renamed.set(el.id, `shell-${el.id}`);
            el.id = `shell-${el.id}`;
          } else el.removeAttribute('id');
        });
        if (renamed.size)
          root.querySelectorAll('svg *').forEach((el) => {
            for (const attr of [...el.attributes]) {
              let v = attr.value;
              for (const [from, to] of renamed) v = v.split(`#${from})`).join(`#${to})`).split(`#${from}"`).join(`#${to}"`);
              if (attr.name === 'href' || attr.name === 'xlink:href') v = renamed.has(v.slice(1)) ? `#${renamed.get(v.slice(1))}` : v;
              if (v !== attr.value) el.setAttribute(attr.name, v);
            }
          });
        return root.innerHTML;
      });
      templates.push(`<template id="shell-${shell.name}">${html}</template>`);
      console.log(`✔ instantané « ${shell.name} » (${(html.length / 1024).toFixed(0)} Ko)`);
      await ctx.close();
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.httpServer.close(resolve));
  }

  const index = await readFile(indexFile, 'utf8');
  if (!index.includes('<!--shells-->')) throw new Error('marqueur <!--shells--> absent de dist/index.html');
  await writeFile(indexFile, index.replace('<!--shells-->', templates.join('\n')));
}

main().catch((err) => {
  console.error('✖ Pré-rendu des instantanés :', err);
  process.exit(1);
});
