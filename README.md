# Pokédex PWA

Pokédex complet, animé et utilisable hors ligne : les 1 025 espèces et leurs formes alternatives
(Méga, Gigamax, régionales…), avec recherche instantanée, filtres, fiches détaillées, cris,
sprites animés, mode shiny, collection personnelle, comparateur, et installation en application
hors ligne (PWA).

**Démo :** https://simeon013.github.io/pokedex-pwa/

> Projet en cours de développement, par étapes. Fait : données et cache (1), liste et recherche (2),
> fiche détaillée et cris (3), sprites animés et shiny (4), collection, comparateur et PWA (6).
> La 3D procédurale (5) est écrite mais masquée (`FEATURE_3D` dans `src/three/capabilities.ts`) :
> rendu jugé insuffisant. À venir : finitions et accessibilité (7).

## Stack

React 19 · Vite · TypeScript strict · Tailwind CSS 4 · Framer Motion · Zustand · React Router ·
Dexie (IndexedDB) · TanStack Virtual · React Three Fiber + drei · Comlink · vite-plugin-pwa (Workbox) ·
Vitest · Playwright. Données : [PokeAPI](https://pokeapi.co), avec repli automatique sur son
miroir statique [PokeAPI/api-data](https://github.com/PokeAPI/api-data).

## Lancer en local

Node.js 20 ou plus récent.

```bash
npm install
npm run dev          # http://localhost:5173
npm run test         # tests unitaires (Vitest)
npm run test:e2e     # parcours navigateur (Playwright)
npm run build        # build de production dans dist/
npm run build:index  # régénère public/data/index.json depuis PokeAPI
```

## Pages

| Route | Contenu |
| --- | --- |
| `/` | Accueil : Pokémon du jour (le même pour tous ce jour-là), raccourcis, aperçu de la collection. |
| `/pokedex` | Liste virtualisée, recherche, filtres, tri. |
| `/pokemon/:id` | Fiche complète ; boutons Vu / Capturé / Shiny obtenu, favori, lien « Comparer ». |
| `/collection` | Anneaux de complétion, progression par région, listes, export / import JSON. |
| `/compare?ids=6,9` | Jusqu'à 4 Pokémon : radar des stats, tableau (meilleures valeurs), faiblesses. URL partageable. |
| `/settings` | Thème, langue, animations, son, cache hors ligne, installation. |

Chaque page est un fichier JavaScript séparé, chargé à la navigation.

## Hors ligne (PWA)

- Manifeste (nom, icônes dont une « maskable », raccourcis) et service worker générés par vite-plugin-pwa.
- **Précache** : l'application et l'index des 1 351 Pokémon sont disponibles hors ligne dès la première visite.
- **Cache à l'usage** : artworks, sprites et cris en *cache first* (90 jours) ; données JSON en
  *stale-while-revalidate*. Les fiches normalisées sont aussi gardées dans IndexedDB (Dexie).
- Nouvelle version : un bandeau propose « Mettre à jour » (jamais de rechargement imposé).
- Réglages : espace utilisé, vidage du cache, demande de stockage persistant, bouton d'installation
  (Chrome, Edge, Android ; sur iOS, « Ajouter à l'écran d'accueil » dans Safari).

## Module 3D (`src/three/`) — masqué

Désactivé par `FEATURE_3D = false` : le code n'est plus chargé ni proposé dans l'interface.

Aucun modèle 3D officiel n'existe en accès libre : chaque modèle est **généré à partir de l'artwork**.

| Fichier | Rôle |
| --- | --- |
| `buildGeometry.ts` | Fonction pure : recadrage, réduction en grille, transformée de distance, puis maillage. |
| `geometry.worker.ts` | Web Worker (Comlink) : décode l'image sur un `OffscreenCanvas`, renvoie des buffers transférés. |
| `loadModel.ts` | Cache IndexedDB (table `geometry`, clé `version\|id\|shiny\|mode\|qualité`) et partage des requêtes en cours. |
| `capabilities.ts` | Détection WebGL et GPU logiciel / appareil modeste → qualité basse ou pas de 3D. |
| `PokemonModel3D.tsx` | Scène React Three Fiber, chargée à la demande (Three.js hors du bundle principal). |

- **Relief** : profondeur `sqrt(distance au bord)` (silhouette « gonflée »), face avant triangulée
  façon marching squares, dos en miroir légèrement assombri, parois le long du contour,
  lissage laplacien des hauteurs et du contour, normales lissées. Maillage fermé (testé).
- **Voxels** : un cube par pixel opaque, plus épais au centre, en `InstancedMesh` (un seul appel de dessin).
- Scène : OrbitControls amortis (zoom borné, sans panoramique), rotation automatique (coupée en
  mouvement réduit), bouton « Recentrer », ombre de contact, fond dégradé aux couleurs des types.
- Repli 2D : pas de WebGL → option absente ; moins de 24 images/s en moyenne → sprite animé et
  message discret, plus de 3D pour la session.

## Déploiement

- **GitHub Pages** : automatique à chaque push sur `main` (`.github/workflows/deploy.yml`).
- **Vercel / Netlify** : importer le dépôt, commande `npm run build`, dossier `dist`
  (configuration détaillée à l'étape 7).

## Données et marque

Projet **non officiel**, réalisé par un fan, sans but commercial. Il n'est ni affilié, ni approuvé,
ni sponsorisé par Nintendo, Game Freak, Creatures Inc. ou The Pokémon Company.
Pokémon et les noms des personnages sont des marques de leurs propriétaires respectifs.
Les données et images proviennent de [PokeAPI](https://pokeapi.co) et de ses dépôts associés ;
les icônes de types et le logo sont des dessins originaux de ce projet.
