# Pokédex PWA

Pokédex complet, animé et utilisable hors ligne : les 1 025 espèces et leurs formes alternatives
(Méga, Gigamax, régionales…), avec recherche instantanée, filtres, fiches détaillées, cris,
sprites animés, mode shiny, collection personnelle, comparateur, et installation en application
hors ligne (PWA).

**Démo :** https://simeon013.github.io/pokedex-pwa/

> Les 7 étapes prévues sont terminées : données et cache, liste et recherche, fiche et cris,
> sprites animés et shiny, collection, comparateur et PWA, finitions et accessibilité.
> La 3D procédurale (étape 5) est écrite mais masquée (`FEATURE_3D` dans
> `src/three/capabilities.ts`) : rendu jugé insuffisant (voir « Limites connues »).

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
npm run build:index  # régénère public/data/ (index, noms traduits, attaques, talents et objets, recherche inversée) depuis PokeAPI
```

## Pages

| Route | Contenu |
| --- | --- |
| `/` | Accueil : Pokémon du jour (le même pour tous ce jour-là), raccourcis, aperçu de la collection. |
| `/pokedex` | Liste virtualisée, recherche, filtres, tri. **Recherche inversée** : « apprend l'attaque » (ex. Séisme) et « peut avoir le talent » (ex. Lévitation), combinables avec les autres filtres ; liens « Qui d'autre… ? » depuis les attaques et talents d'une fiche. **Pokédex régionaux** : menu « Pokédex » (Kanto à Paldea, extensions d'Épée/Bouclier et d'Écarlate/Violet, Hisui, Illumis) ; ordre et numéros du jeu, forme régionale à la place de la forme habituelle (Raichu d'Alola…), lien direct `/pokedex?dex=paldea`. Sur chaque fiche, les numéros régionaux du Pokémon (Kanto #025, Paldea #074…), chacun menant à son Pokédex. |
| `/pokemon/:id` | Fiche complète, dont l'**arbre d'évolution** (conditions avec icônes et image des objets, branches, choix des formes régionales : Raichu d'Alola, Typhlosion de Hisui… ; au clic, l'image vole jusqu'à la fiche suivante) et les **attaques** apprises par jeu (niveau, CT, œuf, maître, autres : type, catégorie, puissance, précision, PP, description), tableau triable ; boutons Vu / Capturé / Shiny obtenu, favori, lien « Comparer ». |
| `/collection` | Anneaux de complétion, progression par région, listes, export / import JSON. |
| `/team` | **Équipes** : 6 Pokémon avec talent, objet tenu et 4 attaques chacun (parmi celles qu'il peut apprendre), plusieurs équipes enregistrées, ordre modifiable. Analyse : faiblesses communes, tableau défensif type × membre, couverture offensive d'après les attaques choisies. Talents et objets qui changent les dégâts pris en compte (Lévitation, Absorb Eau, Filtre, Garde Mystik, Ballon, baies anti-type…, marqués d'un point orange). Partage par lien (`/team?t=25:thunderbolt.surf:static:light-ball,6&n=Kanto`) avec import. Bouton « Ajouter à l'équipe » sur chaque fiche. |
| `/quiz` | **Quiz « Quel est ce Pokémon ? »** : silhouette à deviner, 4 propositions (touches 1 à 4) ou nom à taper (français ou anglais, accents et une faute tolérés). 10 ou 20 questions, générations au choix, indice (types et première lettre) à 1 point au lieu de 2, cri à la révélation, record par mode. **Défi du jour** : 10 Pokémon tirés de la date, les mêmes pour tout le monde, un seul essai compté, série de jours, résultat à partager (cases 🟩🟨🟥). |
| `/damage` | **Calculateur de dégâts** : attaquant, défenseur et attaque (parmi celles qu'il peut apprendre), niveau, talent, objet tenu ; en options EV, nature, boosts et brûlure ; météo, Protection / Mur Lumière, coup critique. Formule de la 9ᵉ génération avec ses arrondis : les 16 tirages, le pourcentage de PV et les chances de K.O. en 1 à 4 coups. Classement des attaques les plus fortes contre le défenseur (ou des 4 attaques d'un membre d'équipe). Accès depuis chaque fiche (« Calculer les dégâts »), depuis le détail d'une attaque, depuis une carte d'équipe (talent, objet et attaques repris), ou via le menu « Depuis mes équipes ». Lien partageable (`/damage?a=6&d=445&m=flamethrower`). |
| `/compare?ids=6,9` | Jusqu'à 4 Pokémon : radar des stats, tableau (meilleures valeurs), faiblesses. URL partageable. |
| `/settings` | Thème, langue, animations, son, **sauvegarde** (export de la collection, des équipes, du quiz et des réglages dans un fichier JSON, restauration après confirmation), cache hors ligne, installation. |
| `/present/:id` | Mode présentation plein écran : un Pokémon à la fois, lecture automatique (8 s). |

Chaque page est un fichier JavaScript séparé, chargé à la navigation.

## Hors ligne (PWA)

- Manifeste (nom, icônes dont une « maskable », raccourcis) et service worker générés par vite-plugin-pwa.
- **Précache** : l'application, l'index des 1 351 Pokémon et la table des 920 attaques sont disponibles hors ligne dès la première visite.
- **Cache à l'usage** : artworks, sprites et cris en *cache first* (90 jours) ; données JSON en
  *stale-while-revalidate*. Les fiches normalisées sont aussi gardées dans IndexedDB (Dexie).
- Nouvelle version : un bandeau propose « Mettre à jour » (jamais de rechargement imposé).
- Réglages : espace utilisé, vidage du cache, demande de stockage persistant, bouton d'installation
  (Chrome, Edge, Android ; sur iOS, « Ajouter à l'écran d'accueil » dans Safari).

## Raccourcis clavier

| Touche | Où | Action |
| --- | --- | --- |
| `/` | partout | Rechercher |
| `S` | partout | Mode shiny |
| `←` `→` | fiche, présentation | Pokémon précédent / suivant (balayage sur mobile) |
| `Échap` | fiche / présentation | Retour à la liste / quitter la présentation |
| `P` | fiche | Mode présentation |
| `Espace` `F` `C` | présentation | Lecture-pause, plein écran, cri |

## Accessibilité

- Audit automatique **axe-core** (WCAG 2.1 A et AA) de chaque page, thèmes clair et sombre,
  ordinateur et mobile, à chaque exécution des tests (`e2e/a11y.spec.ts`) : 0 violation.
- Navigation complète au clavier, lien « Aller au contenu », focus visible, rôles ARIA
  (onglets, liste, combobox de recherche, boutons à état `aria-pressed`, dialogue de présentation).
- `prefers-reduced-motion` respecté (réglable aussi dans l'app) ; la présentation démarre alors en pause.
- Contrastes AA dans les deux thèmes, y compris les badges de types et multiplicateurs ×2 / ×4.
- Interface en français et en anglais ; noms des Pokémon en 8 langues.

## Performance

Mesures Lighthouse 12 sur le build de production (`vite preview`), décembre 2026 :

| Page | Ordinateur | Mobile (4G lente, CPU ÷4) |
| --- | --- | --- |
| Accueil | 99 | 90–95 |
| Pokédex | 99 | 91–98 |
| Fiche | 99 | 94–96 |
| Collection, comparateur, équipes, quiz | 99–100 | 84–93 |
| Réglages | 100 | 87–89 |

Accessibilité 100, bonnes pratiques 100, SEO 100 sur toutes les pages (mobile et ordinateur).

- **Instantanés pré-rendus** : au build, `scripts/prerender-shells.mjs` ouvre l'application
  dans Chromium et capture l'accueil, la liste et une fiche (gabarit, n° `9999` remplacé au
  chargement). Ils sont glissés dans `index.html` : la page s'affiche avant le JavaScript
  (premier affichage 1,2 s au lieu de 2,5 s sur mobile), puis l'application la remplace sans
  saut dès que son image principale est affichée (`src/shell.ts`). Le JavaScript n'est demandé
  qu'une fois l'image de l'instantané arrivée (2 s au plus). Pas d'instantané en anglais ni en
  mode shiny (le contenu serait différent) : l'app s'affiche alors comme avant. Sans Chromium au
  build, l'étape est sautée avec un avertissement.
- Fiche montée par étapes (statistiques d'abord, le reste aux images suivantes) : pas de longue
  tâche au démarrage.
- Liste virtualisée (TanStack Virtual) : seules les cartes visibles (quelques dizaines) sont dans le DOM, sur 1 351 entrées.
- Images : artworks redimensionnés et convertis en WebP par [wsrv.nl](https://wsrv.nl)
  (~12 Ko au lieu de ~145 Ko), PNG d'origine en repli automatique ; l'image principale
  de chaque page est préchargée dès le HTML.
- Code découpé par page, moteur d'animation chargé après le premier affichage, Three.js absent.
- Attaques : table des 920 attaques embarquée (`public/data/moves.json`, 78 Ko compressé),
  chargée seulement à l'approche de la section ; la liste des attaques d'un Pokémon vient de la
  réponse `/pokemon/{id}` déjà en cache. Aucune requête par attaque (souvent plus de 100 par Pokémon).
- Talents (315) et objets tenus (186) embarqués (`public/data/abilities-items.json`, 34 Ko
  compressé), chargés seulement sur la page Équipes.
- Noms traduits des jeux, groupes d'œufs, habitats… embarqués (`public/data/names.json`) :
  une fiche fait ~15 requêtes au lieu de ~60 à la première visite, aucune ensuite.
- Gros rendus en transition React (pas de longue tâche bloquante), places réservées (CLS < 0,01).
- **Fluidité au défilement** (mesurée sur mobile simulé, CPU ÷4) : les cartes n'ont aucune
  animation JavaScript (apparition en CSS, seulement à l'affichage de la liste et aux changements
  de filtre, pas au défilement : animer chaque carte entrante coûtait des images). L'image qui
  vole vers la fiche est une animation FLIP déclenchée au clic (`src/components/spriteFlight.ts`)
  au lieu d'un `layoutId` posé sur chaque carte. JavaScript pendant le défilement divisé par
  deux (1,45 s → 0,77 s sur 2,3 s de défilement).
- **GPU** : pas de flou d'arrière-plan (`backdrop-filter`) sur les cartes et sections posées sur
  le fond (il ne se voyait pas, mais se recalculait à chaque image) ; réservé à ce qui passe
  par-dessus le contenu (en-tête, barres, menus, notifications : `glass-blur`). Halos du fond sur
  une couche fixe à part au lieu d'un `background-attachment: fixed` repeint au défilement.
- Première visite : le service worker précharge ~1 Mo compressé (application, polices, index et
  tables d'attaques, talents, recherche inversée) pour le hors ligne, en arrière-plan, une fois.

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

L'application est 100 % statique : n'importe quel hébergeur de fichiers convient, à condition de
servir `index.html` pour toutes les routes (application monopage).

- **GitHub Pages** : automatique à chaque push sur `main` (`.github/workflows/deploy.yml`).
  Le build reçoit `BASE_PATH=/<nom-du-dépôt>/`, puis `scripts/static-pages.mjs` crée un fichier
  HTML par page (`pokedex.html`, `team.html`…) et par Pokémon (`pokemon/25.html`, 1 351 fiches,
  ~27 Ko chacune) : réponse 200, titre, description et image d'aperçu propres (liens partagés,
  moteurs de recherche), plus `sitemap.xml`. `404.html` sert l'application pour le reste.
- **Vercel** : importer le dépôt, tout est dans `vercel.json` (build, réécriture des routes vers
  `index.html`, cache long des fichiers versionnés, `sw.js` jamais mis en cache).
- **Netlify** : importer le dépôt, tout est dans `netlify.toml` (mêmes règles).
- Autre hébergeur sous un sous-dossier : `BASE_PATH=/sous-dossier/ npm run build`.

## Limites connues

- **Pokédex régionaux** : un Pokédex par jeu (la version la plus récente quand une région en a
  plusieurs : Johto d'Or HeartGold, Unys de Noir 2…) ; une seule carte par numéro (Tauros de
  Paldea : la race Combative). Données figées à la construction (`npx tsx scripts/build-index.ts --dexes`).
- **Calculateur de dégâts** : attaques à puissance variable (Gyroballe, Nœud Herbe…) et coups
  multiples comptés comme un seul coup, ou absents ; terrains, Téracristal, objets et talents qui
  dépendent du déroulé du combat non pris en compte. Les IV sont fixés à 31.
- **3D** : aucun modèle 3D officiel n'est disponible librement ; la 3D générée depuis les
  artworks n'était pas satisfaisante et est masquée.
- **Hors ligne** : l'application, l'index et les fiches déjà ouvertes fonctionnent sans réseau ;
  une fiche jamais consultée nécessite une connexion (les ~1 351 fiches complètes pèseraient
  plusieurs centaines de Mo).
- **Images** : sans réseau, seules les images déjà vues s'affichent. Si wsrv.nl est indisponible,
  les PNG d'origine (plus lourds) prennent le relais.
- **Lighthouse mobile** : 90 et plus sur l'accueil, la liste et les fiches grâce aux instantanés ;
  collection, comparateur, équipes, quiz et réglages (84–93) n'en ont pas, car leur contenu dépend des
  données de l'utilisateur. En anglais ou en mode shiny, aucun instantané n'est affiché (scores
  d'avant, 78–93).
- **Données** : PokeAPI peut avoir quelques jours de retard sur les jeux récents ; certains noms
  (lieux, objets) n'existent qu'en anglais et apparaissent tels quels. L'index embarqué se met à
  jour avec `npm run build:index`.
- **Aperçus de liens** : titre, description et image d'une fiche ne sont propres à chaque Pokémon
  que sur GitHub Pages (pages statiques générées) et seulement en français. Sur Vercel et Netlify,
  toutes les adresses servent `index.html` (aperçu générique). Le mode présentation
  (`/present/25`) a aussi ses pages (~6 Ko, sans instantané).
- **Sauvegarde** : manuelle (fichier à exporter puis restaurer), pas de synchronisation
  automatique entre appareils (pas de compte ni de serveur). La restauration remplace les
  données présentes dans le fichier ; elle ne les fusionne pas.
- **Recherche inversée** : PokeAPI indique qu'un Pokémon *peut* apprendre une attaque, tous jeux et
  méthodes confondus, sans dire dans quel jeu ; une attaque retirée des jeux récents compte toujours.
- **Défi du jour** : « le même pour tout le monde » suppose la même date locale ; deux personnes de
  fuseaux différents peuvent avoir des défis différents au même instant. Le résultat est gardé sur
  l'appareil seulement : rien n'empêche de rejouer sur un autre appareil ou après avoir effacé les
  données. Pas de classement partagé (pas de serveur).
- **Formes régionales dans les évolutions** : le choix « Alola / Galar / Hisui / Paldea » remplace
  chaque Pokémon de la chaîne par sa forme de la région quand elle existe ; les conditions restent
  celles de PokeAPI, données pour les formes habituelles (souvent identiques, parfois liées au jeu).
- **Attaques** : puissance, précision et PP sont les valeurs actuelles, même pour un jeu ancien
  (PokeAPI ne donne les anciennes valeurs que partiellement). Les numéros de CT ne sont pas
  affichés. Les attaques « Obscur » de Colosseum / XD ne sont pas reprises. Pour Pokémon
  Champions, PokeAPI ne liste que la méthode « Entraînement » (onglet « Autres »).
- **Équipes** : l'analyse porte sur les types. Seuls les talents et objets qui changent
  l'efficacité d'un type sont pris en compte (immunités, résistances, Filtre, Peau Féérique,
  Querelleur, Lentiteintée, Ballon, baies anti-type…) ; les baies sont comptées comme si elles
  n'étaient pas encore consommées. Les boosts de puissance (Bandeau Choix, Charbon…), natures,
  statistiques et talents liés à la météo ou au terrain ne le sont pas. Méga-Gemmes et Cristaux Z
  ne sont pas proposés (les Méga-Évolutions sont des Pokémon à part dans l'application). Les attaques proposées sont celles que le
  Pokémon apprend dans au moins un jeu.
- **Plein écran** : indisponible sur iPhone (Safari ne le permet que pour les vidéos) ; la
  présentation y occupe tout de même tout l'écran du navigateur.
- **Langues** : interface en français et en anglais seulement.

## Données et marque

Projet **non officiel**, réalisé par un fan, sans but commercial. Il n'est ni affilié, ni approuvé,
ni sponsorisé par Nintendo, Game Freak, Creatures Inc. ou The Pokémon Company.
Pokémon et les noms des personnages sont des marques de leurs propriétaires respectifs.
Les données et images proviennent de [PokeAPI](https://pokeapi.co) et de ses dépôts associés ;
les icônes de types et le logo sont des dessins originaux de ce projet.
