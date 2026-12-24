/**
 * Pages statiques pour un hébergement sans réécriture d'URL (GitHub Pages).
 *
 * Usage : SITE_URL=https://exemple.github.io/pokedex/ node scripts/static-pages.mjs   (après le build)
 *
 * - 404.html : l'application, pour toute adresse inconnue.
 * - pokedex.html, team.html… : une copie par page fixe, servie pour /pokedex avec une réponse 200.
 * - pokemon/{id}.html : une page par Pokémon (réponse 200) avec son titre, sa description et son
 *   image d'aperçu (liens partagés, moteurs de recherche). Seul l'instantané de la fiche y est
 *   gardé (l'accueil et la liste n'en ont pas besoin) : ~25 Ko par page au lieu de ~90 Ko.
 * - present/{id}.html : mode présentation, mêmes balises, sans instantané (~6 Ko).
 * - sitemap.xml, et robots.txt qui le cite (si SITE_URL est fourni).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const dist = join(import.meta.dirname, '..', 'dist');
const site = process.env.SITE_URL ? new URL(process.env.SITE_URL).href.replace(/\/?$/, '/') : null;

const PAGES = [
  ['pokedex', 'Pokédex'],
  ['collection', 'Ma collection'],
  ['team', 'Équipes'],
  ['quiz', 'Quel est ce Pokémon ?'],
  ['damage', 'Calculateur de dégâts'],
  ['compare', 'Comparer'],
  ['settings', 'Réglages'],
];

const TYPES = {
  normal: 'Normal', fire: 'Feu', water: 'Eau', electric: 'Électrik', grass: 'Plante', ice: 'Glace',
  fighting: 'Combat', poison: 'Poison', ground: 'Sol', flying: 'Vol', psychic: 'Psy', bug: 'Insecte',
  rock: 'Roche', ghost: 'Spectre', dragon: 'Dragon', dark: 'Ténèbres', steel: 'Acier', fairy: 'Fée',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const artwork = (id) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
const dex = (n) => String(n).padStart(4, '0');

/** Remplace titre et description, ajoute les balises d'aperçu. */
function withHead(html, { title, description, path, image }) {
  const meta = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Pokédex" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    image && `<meta property="og:image" content="${esc(image)}" />`,
    image && `<meta name="twitter:card" content="summary" />`,
    site && `<meta property="og:url" content="${esc(site + path)}" />`,
    site && `<link rel="canonical" href="${esc(site + path)}" />`,
  ].filter(Boolean);
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>\n    ${meta.join('\n    ')}`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(description)}" />`);
}

async function main() {
  const index = await readFile(join(dist, 'index.html'), 'utf8');
  const { entries } = JSON.parse(await readFile(join(dist, 'data', 'index.json'), 'utf8'));
  const defaultDescription = /<meta name="description" content="([^"]*)"/.exec(index)?.[1] ?? '';

  await writeFile(join(dist, '404.html'), index);
  for (const [path, title] of PAGES) {
    await writeFile(join(dist, `${path}.html`), withHead(index, { title: `${title} – Pokédex`, description: defaultDescription, path, image: null }));
  }

  // Fiches : seul l'instantané « detail » est utile.
  const detailOnly = index.replace(/<template id="shell-(home|list)">[\s\S]*?<\/template>\n?/g, '');
  // Mode présentation : aucun instantané (plein écran, rendu différent de la fiche).
  const noShell = index.replace(/<template id="shell-[a-z]+">[\s\S]*?<\/template>\n?/g, '');
  await mkdir(join(dist, 'pokemon'), { recursive: true });
  await mkdir(join(dist, 'present'), { recursive: true });
  let bytes = 0;
  for (const e of entries) {
    const name = e.formNames ? (e.formNames.fr ?? e.formNames.en) : (e.names.fr ?? e.names.en);
    const types = e.types.map((t) => TYPES[t] ?? t);
    const kind = types.length > 1 ? `de types ${types.join(' et ')}` : `de type ${types[0]}`;
    const description = `${name} (n° ${dex(e.speciesId)}), Pokémon ${kind} : statistiques, évolutions, attaques, talents, cris et sprites (normal et shiny).`;
    const html = withHead(detailOnly, { title: `${name} (n° ${dex(e.speciesId)}) – Pokédex`, description, path: `pokemon/${e.id}`, image: artwork(e.id) });
    const present = withHead(noShell, { title: `${name} (n° ${dex(e.speciesId)}) – Pokédex`, description, path: `pokemon/${e.id}` /* adresse de référence : la fiche */, image: artwork(e.id) });
    bytes += html.length + present.length;
    await writeFile(join(dist, 'pokemon', `${e.id}.html`), html);
    await writeFile(join(dist, 'present', `${e.id}.html`), present);
  }
  console.log(`✔ ${entries.length} fiches et pages de présentation statiques (${(bytes / 1024 / 1024).toFixed(1)} Mo), ${PAGES.length} pages fixes, 404.html`);

  if (site) {
    const urls = ['', ...PAGES.map(([p]) => p), ...entries.filter((e) => e.isDefault).map((e) => `pokemon/${e.id}`)];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(site + u)}</loc></url>`).join('\n')}\n</urlset>\n`;
    await writeFile(join(dist, 'sitemap.xml'), xml);
    const robots = await readFile(join(dist, 'robots.txt'), 'utf8').catch(() => 'User-agent: *\nAllow: /\n');
    await writeFile(join(dist, 'robots.txt'), `${robots.trimEnd()}\nSitemap: ${site}sitemap.xml\n`);
    console.log(`✔ sitemap.xml (${urls.length} adresses)`);
  }
}

main().catch((err) => {
  console.error('✖ Pages statiques :', err);
  process.exit(1);
});
