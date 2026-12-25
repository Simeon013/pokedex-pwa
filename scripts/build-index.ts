/**
 * Génère `public/data/index.json`, l'index léger de toutes les espèces et formes.
 *
 * Usage : npm run build:index [-- --force]
 *
 * - Les réponses PokeAPI sont mises en cache sur disque (.cache/pokeapi) : une
 *   seconde exécution est quasi instantanée. `--force` vide ce cache.
 * - Respecte HTTPS_PROXY (réseaux d'entreprise, CI).
 * - Si pokeapi.co est injoignable, le client bascule sur le miroir statique
 *   PokeAPI/api-data (voir src/api/pokeapi.ts).
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EnvHttpProxyAgent, fetch as undiciFetch, setGlobalDispatcher } from 'undici';
import { buildIndex } from '../src/api/indexBuilder.ts';
import { localizedNames } from '../src/api/normalize.ts';
import { generationFromRoman } from '../src/domain/generations.ts';
import { TYPE_NAMES } from '../src/domain/models.ts';
import { pokeapi, setFetchImplementation, type LocalizedKind } from '../src/api/pokeapi.ts';
import { ITEM_CATEGORIES, type AbilitiesItemsTable, type AbilityData } from '../src/domain/abilitiesItems.ts';
import { versionGroupName, type MoveInfo, type MovesTable } from '../src/domain/moves.ts';
import { STATIC_NAME_KINDS } from '../src/domain/staticNames.ts';
import { encodeIds, idFromUrl, type LearnersFile } from '../src/domain/learners.ts';
import { DEXES, type DexesFile } from '../src/domain/regionalDex.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = join(root, '.cache', 'pokeapi');
const outFile = join(root, 'public', 'data', 'index.json');
const namesFile = join(root, 'public', 'data', 'names.json');
const movesFile = join(root, 'public', 'data', 'moves.json');
const abilitiesItemsFile = join(root, 'public', 'data', 'abilities-items.json');
const learnersFile = join(root, 'public', 'data', 'learners.json');
const dexesFile = join(root, 'public', 'data', 'dexes.json');
const force = process.argv.includes('--force');

if (process.env.HTTPS_PROXY || process.env.https_proxy) setGlobalDispatcher(new EnvHttpProxyAgent());

const cachePath = (url: string) => join(cacheDir, `${createHash('sha1').update(url).digest('hex')}.json`);

/** fetch avec cache disque : seules les réponses 200 sont conservées. */
setFetchImplementation(async (url, init) => {
  const file = cachePath(url);
  try {
    const body = await readFile(file, 'utf8');
    return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
  } catch {
    // absent du cache
  }
  const res = await undiciFetch(url, init as Parameters<typeof undiciFetch>[1]);
  const body = await res.text();
  if (res.ok) await writeFile(file, body);
  return new Response(body, { status: res.status });
});

async function main() {
  if (force) await rm(cacheDir, { recursive: true, force: true });
  await mkdir(cacheDir, { recursive: true });
  await mkdir(dirname(outFile), { recursive: true });

  const started = Date.now();
  let lastLog = 0;
  const index = await buildIndex({
    concurrency: 16,
    onProgress: ({ done, total }) => {
      if (Date.now() - lastLog > 2000 || done === total) {
        lastLog = Date.now();
        process.stdout.write(`\r  ${done}/${total} Pokémon`);
      }
    },
  });
  process.stdout.write('\n');

  const json = JSON.stringify(index);
  await writeFile(outFile, json);
  const { size } = await stat(outFile);
  const species = new Set(index.entries.map((e) => e.speciesId)).size;
  console.log(
    `✔ ${index.entries.length} entrées (${species} espèces) → public/data/index.json ` +
      `(${(size / 1024).toFixed(0)} Ko) en ${((Date.now() - started) / 1000).toFixed(1)} s`,
  );
}

/**
 * Noms traduits des petites listes fermées (versions de jeu, groupes d'œufs, habitats…) :
 * sans cette table, une fiche déclenchait ~50 requêtes rien que pour les noms de jeux.
 */
async function buildNames() {
  const table: Record<string, ReturnType<typeof localizedNames>> = {};
  for (const kind of STATIC_NAME_KINDS) {
    const { results } = await pokeapi.list(kind);
    for (let i = 0; i < results.length; i += 16) {
      await Promise.all(
        results.slice(i, i + 16).map(async ({ name }) => {
          const r = await pokeapi.localized(kind as LocalizedKind, name);
          table[`${kind}/${name}`] = localizedNames(r.names ?? [], r.name ?? name);
        }),
      );
    }
  }
  const json = JSON.stringify(table);
  await writeFile(namesFile, json);
  console.log(`✔ ${Object.keys(table).length} noms traduits → public/data/names.json (${(json.length / 1024).toFixed(0)} Ko)`);
}

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * Table de toutes les attaques (~940) : type, catégorie, puissance, précision, PP,
 * noms et descriptions en français et en anglais. Une fiche n'a ainsi besoin d'aucune
 * requête par attaque (un Pokémon en apprend souvent plus de cent).
 */
async function buildMoves() {
  const moves: MovesTable['moves'] = {};
  const { results } = await pokeapi.list('move');
  for (let i = 0; i < results.length; i += 16) {
    await Promise.all(
      results.slice(i, i + 16).map(async ({ name }) => {
        const m = await pokeapi.move(name);
        // Attaques « Obscur » de Colosseum/XD : type hors des 18 types, non reprises.
        if (!(TYPE_NAMES as readonly string[]).includes(m.type.name)) return;
        const descriptions: MoveInfo['descriptions'] = {};
        // Entrées de jeu les plus récentes en fin de liste : on garde la dernière par langue.
        for (const f of m.flavor_text_entries) {
          if (f.language.name === 'fr' || f.language.name === 'en') descriptions[f.language.name] = clean(f.flavor_text);
        }
        for (const e of m.effect_entries) {
          if (e.language.name === 'fr' || e.language.name === 'en') {
            descriptions[e.language.name] ??= clean(e.short_effect.replace(/\$effect_chance/g, String(m.effect_chance ?? '')));
          }
        }
        const names = localizedNames(m.names ?? [], m.name);
        moves[m.name] = {
          type: m.type.name as MoveInfo['type'],
          damageClass: m.damage_class.name as MoveInfo['damageClass'],
          power: m.power,
          accuracy: m.accuracy,
          pp: m.pp,
          priority: m.priority,
          names: names.fr ? { en: names.en, fr: names.fr } : { en: names.en },
          descriptions,
        };
      }),
    );
    process.stdout.write(`\r  ${Math.min(i + 16, results.length)}/${results.length} attaques`);
  }
  process.stdout.write('\n');

  const groups = await pokeapi.list('version-group');
  const versionGroups = await Promise.all(
    groups.results.map(async ({ name }) => {
      const v = await pokeapi.versionGroup(name);
      const versions = await Promise.all(v.versions.map((x) => pokeapi.localized('version', x.name)));
      const named = versions.map((x) => localizedNames(x.names ?? [], x.name));
      const names = {
        en: versionGroupName(named.map((n) => n.en)),
        fr: versionGroupName(named.map((n) => n.fr ?? n.en)),
      };
      return { slug: v.name, order: v.order, generation: generationFromRoman(v.generation.name), names };
    }),
  );
  versionGroups.sort((a, b) => a.order - b.order);

  const sorted = Object.fromEntries(Object.entries(moves).sort(([a], [b]) => a.localeCompare(b)));
  const json = JSON.stringify({ versionGroups, moves: sorted } satisfies MovesTable);
  await writeFile(movesFile, json);
  console.log(`✔ ${Object.keys(sorted).length} attaques, ${versionGroups.length} jeux → public/data/moves.json (${(json.length / 1024).toFixed(0)} Ko)`);
}

/** Noms et descriptions (fr, en) : entrée de jeu la plus récente, sinon effet court. */
function texts(
  names: Parameters<typeof localizedNames>[0],
  slug: string,
  flavors: Array<{ text: string; language: { name: string } }>,
  effects: Array<{ short_effect: string; language: { name: string } }>,
): AbilityData {
  const n = localizedNames(names, slug);
  const descriptions: AbilityData['descriptions'] = {};
  for (const f of flavors) if (f.language.name === 'fr' || f.language.name === 'en') descriptions[f.language.name] = clean(f.text);
  for (const e of effects) if (e.language.name === 'fr' || e.language.name === 'en') descriptions[e.language.name] ??= clean(e.short_effect);
  return { names: n.fr ? { en: n.en, fr: n.fr } : { en: n.en }, descriptions };
}

/** Talents (série principale) et objets tenus utiles en combat, pour le Team builder. */
async function buildAbilitiesItems() {
  const abilities: AbilitiesItemsTable['abilities'] = {};
  const { results } = await pokeapi.list('ability');
  for (let i = 0; i < results.length; i += 16) {
    await Promise.all(
      results.slice(i, i + 16).map(async ({ name }) => {
        const a = await pokeapi.ability(name);
        if (a.is_main_series === false) return;
        abilities[a.name] = texts(a.names, a.name, a.flavor_text_entries.map((f) => ({ text: f.flavor_text, language: f.language })), a.effect_entries);
      }),
    );
  }
  const items: AbilitiesItemsTable['items'] = {};
  const itemCategories: AbilitiesItemsTable['itemCategories'] = [];
  for (const slug of ITEM_CATEGORIES) {
    const c = await pokeapi.itemCategory(slug);
    const named = await pokeapi.localized('item-category', slug).catch(() => null);
    const n = localizedNames(named?.names ?? [], slug);
    itemCategories.push({ slug, names: n.fr ? { en: n.en, fr: n.fr } : { en: n.en } });
    await Promise.all(
      c.items.map(async ({ name }) => {
        const it = await pokeapi.item(name);
        items[it.name] = { ...texts(it.names, it.name, it.flavor_text_entries, it.effect_entries), category: slug };
      }),
    );
  }
  const sort = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  const json = JSON.stringify({ abilities: sort(abilities), items: sort(items), itemCategories } satisfies AbilitiesItemsTable);
  await writeFile(abilitiesItemsFile, json);
  console.log(`✔ ${Object.keys(abilities).length} talents, ${Object.keys(items).length} objets → public/data/abilities-items.json (${(json.length / 1024).toFixed(0)} Ko)`);
}

/** Recherche inversée : attaque → Pokémon qui l'apprennent, talent → Pokémon qui l'ont. */
async function buildLearners() {
  const known = new Set((JSON.parse(await readFile(outFile, 'utf8')) as { entries: Array<{ id: number }> }).entries.map((e) => e.id));
  const ids = (list: Array<{ url: string }>) => list.map((p) => idFromUrl(p.url)).filter((id): id is number => id !== null && known.has(id));
  const moveSlugs = Object.keys((JSON.parse(await readFile(movesFile, 'utf8')) as MovesTable).moves);
  const abilitySlugs = Object.keys((JSON.parse(await readFile(abilitiesItemsFile, 'utf8')) as AbilitiesItemsTable).abilities);
  const moves: LearnersFile['moves'] = {};
  const abilities: LearnersFile['abilities'] = {};
  for (let i = 0; i < moveSlugs.length; i += 16) {
    await Promise.all(
      moveSlugs.slice(i, i + 16).map(async (slug) => {
        const list = ids((await pokeapi.move(slug)).learned_by_pokemon ?? []);
        if (list.length) moves[slug] = encodeIds(list);
      }),
    );
  }
  for (let i = 0; i < abilitySlugs.length; i += 16) {
    await Promise.all(
      abilitySlugs.slice(i, i + 16).map(async (slug) => {
        const pokemon = (await pokeapi.ability(slug)).pokemon ?? [];
        const all = ids(pokemon.map((p) => p.pokemon));
        if (!all.length) return;
        const hidden = ids(pokemon.filter((p) => p.is_hidden).map((p) => p.pokemon));
        abilities[slug] = hidden.length ? { all: encodeIds(all), hidden: encodeIds(hidden) } : { all: encodeIds(all) };
      }),
    );
  }
  const json = JSON.stringify({ moves, abilities } satisfies LearnersFile);
  await writeFile(learnersFile, json);
  console.log(`✔ ${Object.keys(moves).length} attaques, ${Object.keys(abilities).length} talents → public/data/learners.json (${(json.length / 1024).toFixed(0)} Ko)`);
}

async function buildDexes() {
  const out: DexesFile = {};
  for (const d of DEXES) {
    const dex = await pokeapi.pokedex(d.slug);
    const entries = [...dex.pokemon_entries].sort((a, b) => a.entry_number - b.entry_number);
    // Numéros consécutifs à partir du premier (0 pour Victini dans Unys, 1 ailleurs).
    const start = entries[0]?.entry_number ?? 1;
    entries.forEach((e, i) => {
      if (e.entry_number !== start + i) console.warn(`⚠ ${d.slug} : n° ${e.entry_number} à la position ${i + 1}`);
    });
    out[d.slug] = { start, ids: entries.map((e) => Number(/\/pokemon-species\/(\d+)\/?$/.exec(e.pokemon_species.url)?.[1] ?? 0)).filter((id) => id > 0) };
  }
  const json = JSON.stringify(out);
  await writeFile(dexesFile, json);
  console.log(`✔ ${DEXES.length} Pokédex régionaux → public/data/dexes.json (${(json.length / 1024).toFixed(0)} Ko)`);
}

const only = process.argv.includes('--dexes') ? buildDexes : process.argv.includes('--abilities-items') ? buildAbilitiesItems : process.argv.includes('--learners') ? buildLearners : null;
(only ? Promise.resolve().then(only) : main()
  .then(buildNames)
  .then(buildMoves)
  .then(buildAbilitiesItems)
  .then(buildLearners))
  .catch((err: unknown) => {
    console.error('\n✖ Échec de la génération de l’index :', err);
    process.exit(1);
  });
