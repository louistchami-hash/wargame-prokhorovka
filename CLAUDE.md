# CLAUDE.md — règles du projet (à lire en premier)

Wargame opératif à mouvement libre, navigateur. Scénario V1 : Prokhorovka, 12 juillet 1943.

## Documents de référence (`docs/`)
Ordre de priorité en cas de contradiction :
1. `docs/PROMPT_COMPLET.md` **partie B** (décisions validées) ;
2. `docs/CONCEPTION_V1.md` (architecture, schémas, jalons) ;
3. `docs/PROMPT_COMPLET.md` partie C (cahier des charges).
Données historiques : partie D ; sources : partie E. Images : `docs/references/`.
Journaux tenus à jour : `docs/DECISIONS.md`, `docs/JALONS.md`.

## Règles absolues
- Pas d'hexagones ni de grille visible (une grille interne fine et invisible est permise pour les calculs).
- Pas de boutons Détacher / Rattacher / Élargir / Resserrer comme interaction principale.
- Pas de chiffre historique inventé ou arrondi sans le signaler.
- Pas d'événement historique scripté et forcé (la chronologie sert à l'IA et à la calibration).
- Pas de logique de jeu dans `render/` ni `ui/`.

## Architecture
- `src/sim/` : pur et déterministe. Ni DOM, ni `Date.now`, ni `Math.random`, ni `Math.sin/cos/exp/atan2/pow`
  → utiliser `src/sim/core/dmath.ts` et `src/sim/core/rng.ts` (xoshiro128**). Itérer en ordre trié par id.
- `sim/` n'importe jamais `render/`, `ui/`, `client/` (vérifié par ESLint).
- L'IA ne reçoit qu'un `SideView`, jamais le `GameState`.
- Types inférés des schémas Zod (`src/schema/`). Données en JSON dans `data/`, validées.

## Données géographiques
- Éditables : `terrain.geojson`, `deployment.geojson` (WGS84). Cuites (mètres locaux, Transverse Mercator) : `baked/`.
- OSM = carte actuelle : seulement la géométrie stable ; tout le reste est calé sur les cartes d'époque (partie B, Q2).
- Overpass est inaccessible depuis l'environnement : OSM est lu via Overture Maps sur S3 (`tools/research/`).

## Provenance
Toute donnée porte `confidence` : `A` (archives), `B` (synthèse), `C` (estimation, `note` obligatoire) ou
`design` (paramètre de jeu). Sources référencées dans `data/scenarios/*/sources.json`.

## Méthode
- Un jalon à la fois. À la fin : critères (partie B.3), tests, `JALONS.md` + `DECISIONS.md`,
  commit « Jalon N terminé », push, **republication de l'aperçu** (`docs/APERCU.md`), compte rendu court
  avec captures, puis **arrêt et attente de l'OK**. L'utilisateur valide via l'aperçu en ligne (pas d'environnement local).
- Commits intermédiaires réguliers et push. Faire simple d'abord, signaler toute simplification.
- Choix important et ambigu → poser la question.

## Commandes
- `npm run dev` — serveur de développement (Vite, http://localhost:5173)
- `npm test` — tests du moteur et des schémas (Vitest)
- `npm run test:smoke` — test de fumée du rendu (Playwright, Chromium)
- `npm run validate` — validation de toutes les données de `data/`
- `npm run bake` — cuit terrain.geojson, deployment.geojson et l'altitude → `baked/` (à relancer après toute édition ; la validation signale une cuisson périmée)
- `npm run fetch-elevation` — télécharge les tuiles d'altitude (dossier `elevation.src/`, ignoré par git)
- `npm run schemas` — régénère `schemas/*.schema.json` (à relancer après toute modification de `src/schema/`)
- `npm run typecheck`, `npm run lint`, `npm run build`
- `npm run basemap` — pré-rend le fond de carte en tuiles (`public/basemap/`, non versionné) : après toute édition du terrain et avant `build:preview`
- `npm run build:preview` — build de l'aperçu publié sur claude.ai (voir `docs/APERCU.md`) : à republier à chaque fin de jalon
- TypeScript reste en 6.0.x (typescript-eslint ne gère pas encore 7.x).
