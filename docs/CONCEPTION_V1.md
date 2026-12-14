# Wargame opératif à mouvement libre — Dossier de conception V1
### Scénario test : Prokhorovka, 12 juillet 1943

> Livrable de l'étape 2 de la « méthode imposée » : architecture, schémas de données, jalons, questions.
> **Aucune ligne de code de jeu n'est écrite.** J'attends ta validation.

---

## 0. Ce que j'ai lu, et ce qui manque

| Pièce | État |
|---|---|
| Cahier des charges (`PROMPT_Claude_Code.md`) | Lu en entier |
| Annexe de données (`ANNEXE_Prokhorovka_donnees.md`) | Lue en entier et recoupée chiffre par chiffre (§7 ci-dessous) |
| **Miniatures YouTube de référence** | **Non reçues.** Seuls les deux fichiers `.md` sont arrivés dans la session |
| **Carte de la bataille du 12/07/1943** | **Non reçue** |

Sans la carte, je ne peux pas caler le placement des unités ni le tracé des balki et du fossé antichar. Le style visuel est décrit assez précisément au §12 pour démarrer, mais les miniatures restent nécessaires pour valider le rendu.

**Accès réseau de cette session (testé) :**
- ✅ **Altitude** : les tuiles de relief AWS Terrain Tiles (`s3.amazonaws.com/elevation-tiles-prod`, dérivées du SRTM à environ 30 m) sont accessibles. Je peux construire le raster d'altitude moi-même.
- ❌ **OpenStreetMap (Overpass), OpenTopoMap, Wikipédia et dupuyinstitute.org** sont bloqués par la politique réseau de l'environnement. Pour caler villages, routes et rivières, il faut soit autoriser ces hôtes (au jalon 1, je te le demanderai par la procédure prévue), soit que tu me fournisses les coordonnées, soit que je numérise à partir de ta carte.
- Attention de toute façon : **le OSM moderne n'est pas la carte de 1943.** Routes asphaltées, lotissements et villages disparus ou déplacés ne correspondent pas. Je propose d'utiliser OSM pour la géométrie stable (Psel, voie ferrée, relief, emplacement des villages anciens) et la carte d'époque pour le reste.

---

## 1. Architecture

### 1.1 Choix techniques

| Domaine | Choix | Pourquoi |
|---|---|---|
| Langage, build | **TypeScript strict + Vite** | Conforme au cahier des charges |
| Rendu carte | **PixiJS v8** (WebGL, WebGPU si disponible) | Des centaines de sprites, zoom fluide, maillages pour les flèches et les bandes de front |
| Panneaux d'interface | **Preact + signals** (environ 4 ko) | Les panneaux (unité, journal, barre de tour) sont du DOM classique. Les écrire sans bibliothèque coûte plus cher à maintenir. Toute l'interaction **sur la carte** reste dans Pixi |
| Schémas | **Zod** : les types TS sont **inférés** des schémas, une seule source de vérité. Export JSON Schema (`zod-to-json-schema`) pour éditer les JSON avec autocomplétion | Le cahier des charges exige des JSON validés par schéma |
| Moteur | TS pur dans un **Web Worker** (protocole de messages typé) | Séparation stricte, interface fluide pendant la résolution |
| Tests | **Vitest** (moteur et calibration), Playwright pour quelques tests de fumée du rendu | |
| Outils de données | Scripts Node dans `tools/` : téléchargement de l'altitude, projection et « cuisson » du terrain, validation, calibration par lots | Le terrain est édité en GeoJSON (QGIS, geojson.io), puis compilé |

### 1.2 Arborescence

```
prokhorovka/
├─ data/                              ← données pures, aucune logique
│  ├─ equipment/equipment.json        catalogue de matériel (tous scénarios)
│  ├─ toe/                            organigrammes théoriques 1943 [C]
│  └─ scenarios/prokhorovka-1943/
│     ├─ scenario.json                cadre, horloge, météo, options, objectifs, victoire, calibration
│     ├─ oob.de.json, oob.su.json     ordre de bataille (définitions + état initial)
│     ├─ terrain.geojson              couches vectorielles, en WGS84 (éditables)
│     ├─ elevation.src/               tuiles brutes téléchargées
│     ├─ ai-plan.su.json, ai-plan.de.json
│     └─ sources.json                 bibliographie référencée par les champs `source`
├─ src/
│  ├─ schema/                         schémas Zod et types inférés (partagés par tous)
│  ├─ sim/                            MOTEUR PUR : pas de DOM, pas de Date.now, pas de Math.random
│  │  ├─ core/        rng.ts (xoshiro128**), dmath.ts (maths déterministes), geom/ (vecteurs,
│  │  │               segments, polygones, index spatial), hash.ts (empreinte d'état)
│  │  ├─ terrain/     TerrainIndex : requêtes ponctuelles, grille de coût, ligne de vue, franchissements
│  │  ├─ scenario/    chargement, application des options, construction de l'état initial
│  │  ├─ systems/     command, orders (décomposition QG → enfants), movement, frontage,
│  │  │               detection, contact, combat, artillery, losses, repair, morale,
│  │  │               influence, supply, sun (lever et coucher calculés), weather
│  │  ├─ knowledge/   SideView : ce qu'un camp sait (brouillard, dernières positions connues)
│  │  ├─ ai/          operational/ (plan, axes, réserves), tactical/ (colmatage, contre-attaques)
│  │  ├─ turn.ts      resolveTurn(state, orders, seed) → { state, replay, events }
│  │  └─ worker.ts    point d'entrée du worker
│  ├─ client/                         GameClient : dialogue avec le worker, ordres en cours, sauvegarde
│  ├─ render/                         PixiJS uniquement de l'affichage
│  │  ├─ camera.ts, layers/ (terrain, labels, influence, frontline, envelopes, hqLinks,
│  │  │   frontBands, counters, orders, fog, overlays), symbols/ (générateur de pions OTAN),
│  │  └─ replay/ (interpolation entre instantanés de sous-pas)
│  └─ ui/
│     ├─ interaction/                 gestes → brouillons d'ordres (sélection, lasso, glisser,
│     │                               flèche, ligne, poignées, menu contextuel)
│     ├─ zoom/                        état du zoom sémantique (formations ouvertes)
│     └─ panels/                      UnitPanel, TurnBar, EventLog, ReplayControls, Legend, Tooltip
├─ tools/   fetch-elevation.ts, bake-terrain.ts, validate-data.ts, calibrate.ts
└─ tests/   sim/*.test.ts, determinism.test.ts, calibration.test.ts
```

### 1.3 Flux de données

```
           ┌─────────────── Web Worker ────────────────┐
 data/*.json ──► scenario loader ──► GameState (autorité)
           │                            │                 │
           │        SideView(DE) ◄──────┤──────► SideView(SU) ──► IA SU ──┐
           └────────────│───────────────────────────────────────────────│─┘
                        ▼ (postMessage)                                  │
   render ◄── ClientStore (vue du joueur, sélection, zoom, brouillons)   │
     ▲               ▲                                                  │
     │               │ gestes                                            │
     └──── ui ───────┘                                                  │
                     │ « Fin de la phase d'ordres » : OrderSet(DE)       │
                     ▼                                                  ▼
           resolveTurn(state, {DE, SU}, seed(partie, tour))
                     │  6 sous-pas : commande → mouvement → détection → contact
                     │               → combat/artillerie → pertes → ravitaillement
                     │               → influence/contrôle → moral
                     ▼
           nouvel état + ReplayLog (instantanés par sous-pas, filtrés par camp)
                     + journal d'événements (filtré par camp)
```

**Règles qui garantissent la séparation :**
1. `sim/` n'importe jamais `render/`, `ui/` ou `client/`. Une règle ESLint `no-restricted-imports` le vérifie.
2. L'IA reçoit **un `SideView`, jamais le `GameState`**. Le typage l'empêche de tricher.
3. `ui/` produit des **brouillons d'ordres**. Les fonctions qui les interprètent (chemin proposé, répartition d'une ligne entre sous-unités, front min et max) sont des **fonctions pures de `sim/`**. Elles s'exécutent aussi dans le fil principal pour l'aperçu instantané. C'est du code de règles **partagé**, pas de la logique dans l'interface. Seul le worker fait autorité.
4. Le rendu ne lit que des vues. Il ne calcule ni densité, ni contact, ni ligne de front : il les reçoit.

### 1.4 Déterminisme (base du multijoueur et des relectures)
- PRNG à graine (`xoshiro128**`). Chaque sous-pas et chaque système dérive son propre flux (`seed ⊕ tour ⊕ sous-pas ⊕ système`). Ajouter un tirage dans un système ne décale pas les autres.
- **Point technique important :** `Math.sin`, `cos`, `exp`, `atan2` et `pow` **ne donnent pas forcément le même résultat au dernier bit** entre V8 (Chrome) et SpiderMonkey (Firefox). Pour un multijoueur entre navigateurs différents, le moteur passe par `dmath.ts` (implémentations maison, polynomiales). `sqrt` et les quatre opérations de base sont exactes en IEEE 754.
- Itérations toujours dans un ordre trié par identifiant, jamais selon l'ordre d'un `Set` construit au hasard.
- Une empreinte de l'état (`hash`) à chaque fin de tour : test de déterminisme et détection de désynchronisation plus tard.

### 1.5 Multijoueur futur : un choix à anticiper
Le moteur pur permet deux modèles **sans refonte** :
- **Lockstep** : chaque client calcule le tour, on n'échange que les ordres. Simple, mais **chaque client possède l'état complet** : un client modifié voit à travers le brouillard.
- **Serveur qui fait autorité** : le même `sim/` tourne sous Node et envoie à chacun son `SideView`. C'est plus sûr.

Je n'implémente ni l'un ni l'autre en V1. Je garantis seulement que les deux restent possibles.

### 1.6 Extensibilité d'échelle
Rien n'est écrit en dur pour « bataillon », « heure » ou « 20 km » :
- `scale.turnDuration_min`, `scale.substeps` ;
- les **niveaux d'organisation sont des indices** (`level`) décrits dans le scénario : nom, front min/opt/max par arme et posture, rayon de commandement, délai d'ordres de base ;
- `scale.maneuverLevel` donne le niveau le plus bas qui se manœuvre (bataillon en V1, division pour un théâtre) ;
- la résolution des grilles internes (coût, influence, ligne de vue) dépend de la taille de la carte.

Un théâtre entier exigera bien sûr d'autres choses (carte tuilée, agrégation des données). Mais le moteur, lui, n'aura pas à être réécrit.

---

## 2. Principes du modèle (décisions qui structurent les types)

1. **Seuls les éléments manœuvrables existent physiquement.** Les bataillons, et les éléments de QG traités comme des bataillons, ont une position, un front et une posture. **Une formation (régiment, brigade, division, corps) est un agrégat** : sa position est celle de son QG, son enveloppe est calculée sur ses descendants, son front est l'union des fronts de ses enfants. Le « pion de division » du dézoom est une **vue**, pas un objet de simulation. C'est ce qui permet le détachement « naturel » : il n'y a rien à détacher.
2. **Désignation historique et niveau moteur sont séparés.** Le 18e Corps blindé garde son symbole `XXX` et le nom « 18 тк ». Pour le moteur il est au niveau `division`. La 181e Brigade blindée est au niveau `regiment`. L'équivalence est une donnée, pas un cas particulier.
3. **Tout est du « matériel »**, y compris l'infanterie. Le catalogue contient des T-34 et des Pak 40, mais aussi des « groupes de combat de fusiliers » (avec leurs armes collectives), des mortiers et des camions. Les hommes sont la somme des servants. La valeur de combat est **toujours calculée** à partir de ce contenu.
4. **Les compagnies existent en données** (matériel par compagnie, pour les pertes et le panneau) mais ne se déplacent pas.
5. **Ordres à la formation et ordres directs coexistent.** Un ordre donné à une division est décomposé par son QG en ordres pour ses enfants. Un ordre donné ensuite directement à un enfant **remplace** sa part. L'enfant est alors marqué « ordre propre », et la décomposition de la division se refait sans lui. Proposition à valider (question Q11).
6. **Les véhicules endommagés laissent une épave sur la carte.** À la fin de chaque tour, le camp qui contrôle le terrain de l'épave peut la récupérer (elle passe « en réparation » avec un délai). S'il ne la récupère pas, elle est perdue pour lui. C'est exactement le mécanisme historique qui explique le faible nombre de pertes allemandes définitives (annexe §6).
7. **Provenance partout.** Chaque chiffre de données porte `confidence` (A, B ou C) et, si besoin, `source` et `note`. J'ajoute la valeur **`"design"`** pour les paramètres de jeu (fronts, vitesses, malus). Ce ne sont pas des affirmations historiques, et l'annexe utilise déjà ce mot au §1. À valider (Q5).

---

## 3. Schémas de données (TypeScript)

> Les types sont écrits ici à la main pour être lisibles. Dans le code, ils seront **inférés des schémas Zod**.

### 3.1 Commun

```ts
export type Confidence = "A" | "B" | "C" | "design";
export type SourceId = string;               // clé dans sources.json

export interface Provenance {
  confidence: Confidence;
  source?: SourceId[];
  note?: string;                             // obligatoire si confidence === "C" ("à vérifier")
}

/** Un nombre avec sa provenance, pour les données historiques. */
export interface Sourced<T = number> extends Provenance { value: T }

export type Meters = number; export type Km = number; export type Minutes = number;
export type Deg = number;                    // 0 = nord, sens horaire

/** Repère local : x vers l'est, y vers le nord, origine = scenario.map.origin. */
export interface Vec2 { x: Meters; y: Meters }
export type Polyline = Vec2[];
export type Polygon = Vec2[][];              // anneau extérieur + trous

export type SideId = "DE" | "SU";
export type UnitId = string;                 // ex. "de.lssah.pzr1.ii"
export type EquipmentId = string;            // ex. "pz4_lang", "t34_76_43", "su_rifle_squad"
export type TerrainTypeId = string;          // ex. "steppe", "village", "balka"
```

### 3.2 Catalogue de matériel (`equipment.json`)

```ts
export type EquipmentCategory =
  | "tank" | "commandTank" | "observationTank" | "assaultGun" | "tankDestroyer"
  | "spArtillery" | "towedArtillery" | "rocketArtillery" | "towedAT" | "aaGun"
  | "infantrySquad" | "mgTeam" | "mortar" | "halftrack" | "armoredCar" | "truck";

/** Classe de cible : c'est ce que voit le tireur. */
export type TargetClass = "heavyArmor" | "mediumArmor" | "lightArmor" | "softVehicle" | "gun" | "infantry";

/** Tranches de distance (m), définies une fois dans le catalogue. Ex. [0,500,1000,1500,2000,3000]. */
export interface RangeBands { edges_m: number[]; prov: Provenance }

export interface EquipmentType {
  id: EquipmentId;
  name: string;                         // "Pz.Kpfw. IV Ausf. G/H (7,5 cm L/43-48)"
  shortName: string;                    // "Pz IV lang"
  nation: SideId;
  category: EquipmentCategory;
  targetClass: TargetClass;
  crew: number;                         // pour un groupe d'infanterie : effectif du groupe
  armor?: { front_mm: Sourced; side_mm: Sourced; rear_mm?: Sourced; top_mm?: Sourced };
  /** Tir direct antichar : pénétration et probabilité relative de coup au but, par tranche. */
  antiArmor?: { penetration_mm: Sourced<number[]>; hit: Sourced<number[]>; rof_perMin: Sourced };
  /** Efficacité contre le personnel et les cibles molles, par tranche (indice 0..N, "design"). */
  antiPersonnel?: Sourced<number[]>;
  indirect?: { caliber_mm: number; maxRange_m: Sourced; hePower: Sourced; rof_perMin: Sourced };
  mobility: {
    class: MobilityClass;                // tracked_heavy, tracked_medium, wheeled, foot, towed
    road_kmh: Sourced; offroad_kmh: Sourced;
    bridgeClass_t?: Sourced;             // poids pour la capacité des ponts
  };
  reliability: Sourced;                  // probabilité de panne par heure de marche (design)
  fuel_per100km?: Sourced;               // en « unités de carburant » abstraites (design)
  ammoLoad?: Sourced;
  silhouette: Sourced;                   // facteur de visibilité et de probabilité d'être touché
  detectionRange_m?: Sourced;            // capacité d'observation propre (optique, tourelle)
  prov: Provenance;
}

export type MobilityClass = "tracked_heavy" | "tracked_medium" | "tracked_light" | "halftrack"
                          | "wheeled" | "towed" | "foot";
```

Les données techniques (blindage, pénétration) ne sont pas dans l'annexe. Elles seront donc marquées `C` avec la source consultée et `note: "à vérifier"`. Les coefficients de jeu seront marqués `design`.

### 3.3 Terrain

```ts
export interface TerrainTypeEffects {
  id: TerrainTypeId;
  label: string;
  /** Multiplicateur de vitesse par classe de mobilité (0 = infranchissable). */
  speed: Record<MobilityClass, number>;
  cover: { direct: number; indirect: number };   // réduction des pertes, 0..1
  concealment: number;                           // réduit la détection, 0..1
  losHeight_m: number;                           // hauteur de masque (bosquet, village)
  defenseMod: number;                            // multiplicateur pour le défenseur
  supplyCost: number;                            // coût relatif d'un chemin de ravitaillement
  influenceBlock: number;                        // 0..1, atténuation de l'influence
  prov: Provenance;
}

export interface LinearTypeEffects {
  id: "river" | "stream" | "road_main" | "road_dirt" | "railway" | "rail_embankment" | "at_ditch" | string;
  /** Franchissement hors point de passage, par classe de mobilité. */
  crossing: Record<MobilityClass, { allowed: boolean; time_min: number; disorg: number }>;
  /** Pour les routes : vitesse le long de l'axe. */
  along?: Record<MobilityClass, number>;
  losHeight_m?: number;                          // remblai
  engineersNegate?: boolean;                     // fossé antichar
  prov: Provenance;
}

export type TerrainFeature =
  | { id: string; kind: "area";  type: TerrainTypeId; geometry: Polygon; name?: string; prov: Provenance }
  | { id: string; kind: "line";  type: LinearTypeEffects["id"]; geometry: Polyline; width_m?: number;
      name?: string; prov: Provenance }
  | { id: string; kind: "crossing"; type: "bridge" | "ford" | "pontoon"; pos: Vec2; lineId: string;
      capacity_perSubstep: number; maxBridgeClass_t?: number; owner?: SideId; prov: Provenance };

export interface NamedPlace {
  id: string; name: string; names?: { ru?: string; de?: string; fr?: string };
  kind: "height" | "village" | "sovkhoz" | "town" | "station" | "other";
  pos: Vec2; elevation_m?: number;               // ex. cote 252.2 → 252.2
  prov: Provenance;
}

export interface TerrainData {
  origin: { lat: number; lon: number };          // projection locale (Transverse Mercator centrée)
  bounds: { minX: Meters; minY: Meters; maxX: Meters; maxY: Meters };
  elevation: { file: string; cellSize_m: number; cols: number; rows: number; format: "int16_dm" };
  types: { areas: TerrainTypeEffects[]; lines: LinearTypeEffects[] };
  defaultArea: TerrainTypeId;                    // "steppe"
  features: TerrainFeature[];
  places: NamedPlace[];
}
```

Le terrain est édité en GeoJSON WGS84. `tools/bake-terrain.ts` le projette en mètres, le valide (aucun point de franchissement sans rivière, polygones fermés, etc.) et produit les grilles internes : coût par classe de mobilité, couvert, masques de ligne de vue. Ces grilles sont invisibles, à 25 ou 50 m de pas, comme l'autorise le §15.

### 3.4 Unités

```ts
export type Branch =
  | "panzer" | "panzergrenadier" | "tank" | "heavyTank" | "motorRifle" | "mechanized"
  | "rifle" | "airborne" | "artillery" | "rocketArtillery" | "spArtillery" | "antitank"
  | "assaultGun" | "recon" | "engineer" | "antiair" | "motorcycle" | "signals" | "hq";

export type Designation =     // libellé historique, sert à l'affichage
  | "army" | "corps" | "tankCorps" | "mechCorps" | "rifleCorps" | "division"
  | "regiment" | "brigade" | "battalion" | "abteilung" | "detachment" | "company";

export type SizeSymbol = "I" | "II" | "III" | "X" | "XX" | "XXX" | "XXXX";

export interface Commander { name: string; rank: string; skill?: Sourced; prov: Provenance }

/** Définition statique : ce qui ne change pas pendant la partie. */
export interface UnitDef {
  id: UnitId;
  name: string;                    // "SS-Panzergrenadier-Regiment 2"
  shortName: string;               // "SS-PzGR 2", "181 tbr"
  side: SideId;
  designation: Designation;
  sizeSymbol: SizeSymbol;
  level: number;                   // indice moteur (scenario.scale.levels)
  branch: Branch;
  motorized: boolean;
  originalParentId: UnitId | null;
  isHQ: boolean;                   // élément de QG manœuvrable (porte le rayon de commandement)
  hqOf?: UnitId;                   // pour un élément de QG : la formation qu'il commande
  commander?: Commander;
  /** Compagnies : en données seulement, non manœuvrables. */
  companies?: { id: string; name: string; equipment: Record<EquipmentId, number>; prov: Provenance }[];
  toeRef?: string;                 // organigramme théorique utilisé pour compléter
  display?: { color?: string; stripe?: string };   // couleur et liseré de formation
  prov: Provenance;
}

export interface EquipStock { operational: number; damaged: number; inRepair: number; destroyed: number; captured?: number }

export type Posture = "attack" | "advance" | "defend" | "holdFirm" | "delay" | "withdraw" | "reserve" | "march";

/** État dynamique : c'est ce que le moteur modifie et ce qu'on sauvegarde. */
export interface UnitState {
  id: UnitId;
  parentId: UnitId | null;                   // peut changer (Kampfgruppe, §5.4)
  // — Uniquement pour les éléments manœuvrables (level ≥ maneuverLevel) —
  pos?: Vec2;
  facing?: Deg;
  front?: { line: Polyline; width_km: number };  // bande tenue ; width_km = longueur de line
  path?: Polyline;                           // chemin en cours
  // — Pour tous —
  posture: Posture;
  equipment: Record<EquipmentId, EquipStock>;
  personnel: { present: number; killed: number; wounded: number; missing: number };
  morale: number; fatigue: number; experience: number; cohesion: number;  // 0..100
  disorganization: number;                   // 0..100, perturbation temporaire (franchissement, réorg.)
  entrenchment: number;                      // 0..1, monte avec le temps passé immobile en défense
  supply: { ammo: number; fuel: number; inSupply: boolean; pathCost?: number };
  command: { distanceToHQ_m: number; linkQuality: number; overridesParent: boolean };
  orders: OrderId[];                         // ordres actifs ou en transmission
  flags: { inContact: boolean; encircled: boolean; broken: boolean; reorganizingUntil?: number };
}
```

**Niveaux d'organisation (dans le scénario) :**

```ts
export interface LevelDef {
  level: number;                     // 0 = armée … 4 = bataillon
  name: string;
  frontage_km: Record<"default" | Branch, { min: number; opt: number; max: number }>;
  postureFrontageMod: Partial<Record<Posture, number>>;
  commandRadius_km: number;
  orderDelayBase_min: number;
  prov: Provenance;                  // "design"
}
```

### 3.5 Ordres

```ts
export type OrderId = string;

export type Condition =
  | { type: "atTime"; minute: number }                      // minutes depuis le début de la partie
  | { type: "lossesExceed"; pct: number }
  | { type: "enemyWithin"; dist_m: number }
  | { type: "orderComplete"; orderId: OrderId }
  | { type: "and" | "or"; of: Condition[] };

interface OrderBase {
  id: OrderId;
  side: SideId;
  target: UnitId;                     // une unité ou une formation (= niveau affiché)
  issuedAt: number;                   // minute de jeu
  start?: Condition;                  // « attaquer à 08:30 »
  abort?: { when: Condition; then: OrderSpec };   // « se replier si pertes > X % »
  parentOrder?: OrderId;              // si produit par la décomposition d'un ordre de formation
}

export type OrderSpec =
  | { kind: "move";    dest: Vec2; route: "road" | "fastest" | "covered"; facing?: Deg }
  | { kind: "attack";  axis: Polyline; objective?: Vec2; intensity: "probe" | "normal" | "allOut" }
  | { kind: "hold";    line: Polyline; reserveFraction?: number; assignments?: Record<UnitId, Polyline> }
  | { kind: "frontage"; width_km: number; line?: Polyline }  // poignées d'extrémité
  | { kind: "posture"; posture: Posture; localCounterattack: boolean }
  | { kind: "fire";    mission: "preparation" | "support" | "counterbattery" | "harass";
      area: { center: Vec2; radius_m: number } | { polygon: Polygon };
      supporting?: UnitId; from?: Condition; durationMin?: number }
  | { kind: "reattach"; newParent: UnitId }                  // §5.4
  | { kind: "formGroup"; members: UnitId[]; leaderHQ: UnitId; name: string };

export type Order = OrderBase & OrderSpec;

/** Cycle de vie calculé par le moteur. */
export interface OrderRuntime { id: OrderId; status: "inTransmission" | "waiting" | "active" | "done" | "aborted" | "superseded"; effectiveAt: number }

export interface OrderSet { side: SideId; turn: number; orders: Order[] }
```

### 3.6 Scénario

```ts
export interface WeatherHour {
  hour: number;                                     // heure de jeu (référence de fuseau : Q3)
  cloud: "clear" | "scattered" | "low" | "overcast";
  precip: "none" | "rain" | "thunderstorm";
  visibility_km: number;
  ground: "dry" | "wet" | "mud";
  airOps: number;                                   // 0..1, si un module aérien est retenu (Q6)
  prov: Provenance;
}

export interface ScenarioOption {
  id: string; label: string; default: string;
  choices: { id: string; label: string; prov: Provenance; patches: OobPatch[] }[];
}
export type OobPatch =
  | { op: "setEquipment"; unit: UnitId; equipment: EquipmentId; operational: number }
  | { op: "removeUnit" | "addUnit"; unit: UnitId; def?: UnitDef; state?: Partial<UnitState> };

export interface Objective {
  id: string; place: string; pos: Vec2; radius_m: number;
  points: Record<SideId, number>; initialController: SideId | null; prov: Provenance;
}

export interface Reinforcement { unit: UnitId; arrive: Condition; entry: Vec2; prov: Provenance }
export interface SupplySource { side: SideId; kind: "edge" | "road" | "depot"; geometry: Polyline | Vec2; throughput?: number }

export interface Scenario {
  id: string; name: string; version: string; date: string;      // "1943-07-12"
  clock: {
    displayZone: "Europe/Moscow" | "Europe/Berlin" | "UTC";    // Q3
    startUTC: string;                                          // ISO
    turns: number; turnDuration_min: number; substeps: number;
  };
  scale: { maneuverLevel: number; levels: LevelDef[]; engagementRange_m: Record<Branch | "default", number>;
           gridCell_m: number };
  map: { terrain: string; origin: { lat: number; lon: number } };
  weather: WeatherHour[];
  sides: Record<SideId, {
    name: string; color: string;
    supplySources: SupplySource[];
    reinforcements: Reinforcement[];
    withdrawals: { unit: UnitId; at: Condition; prov: Provenance }[];
    aiPlan: string;                                            // fichier ai-plan.*.json
  }>;
  oob: { defs: UnitDef[]; initial: UnitState[] };              // assemblé à partir de oob.*.json
  options: ScenarioOption[];
  objectives: Objective[];
  victory: { lossWeights: Record<EquipmentCategory | "personnel", number>;
             encircledPenalty: number;
             thresholds: { decisive: number; marginal: number } };
  calibration: CalibrationTargets;
  sources: SourceId[];
}

export interface CalibrationTargets {
  armorLossRatio_SU_DE: { min: number; max: number; prov: Provenance };     // 4..6 (annexe §6)
  deArmorDamagedOrDestroyed: { min: number; max: number; prov: Provenance }; // 60..80
  suArmorDamagedOrDestroyed: { min: number; max: number; prov: Provenance }; // 340..359 (Glantz : ≥400)
  deCasualties: Sourced; suCasualties: Sourced;                             // 842 / 3 563
  deIrrecoverableMax: Sourced;                                              // « très peu »
  noDecisiveBreakthrough: true;
  seeds: number;                                                            // nombre de parties simulées
}
```

### 3.7 État de partie, vues et relecture

```ts
export interface GameState {
  schemaVersion: number; scenarioId: string; optionChoices: Record<string, string>;
  seed: number; turn: number; minute: number;
  units: Record<UnitId, UnitState>;
  orders: Record<OrderId, Order & { runtime: OrderRuntime }>;
  wrecks: { id: string; pos: Vec2; side: SideId; equipment: EquipmentId; count: number; unit: UnitId; since: number }[];
  control: { cell_m: number; data: Int8Array };     // influence signée (sérialisée en base64)
  knowledge: Record<SideId, KnowledgeState>;
  objectives: Record<string, SideId | null>;
  log: GameEvent[];
}

export interface KnowledgeState {
  contacts: Record<UnitId, { lastSeen: number; pos: Vec2; front?: Polyline; estStrength: "weak" | "medium" | "strong";
                              identified: boolean; levelSeen: number }>;
}

/** Ce qu'un camp (joueur ou IA) a le droit de voir. */
export interface SideView {
  side: SideId; turn: number; minute: number;
  own: Record<UnitId, UnitState>;
  enemy: KnowledgeState["contacts"];
  control: GameState["control"];                    // ligne de front perçue
  objectives: GameState["objectives"];
  events: GameEvent[];
}

export interface ReplayFrame { minute: number; units: Record<UnitId, { pos: Vec2; front?: Polyline; strength: number }>;
                               contacts: { a: UnitId; b: UnitId; zone: Polyline; intensity: number }[];
                               fire: { from: Vec2; to: Vec2; kind: "direct" | "indirect" }[] }
export interface ReplayLog { side: SideId; frames: ReplayFrame[] }   // déjà filtré par le brouillard

export type GameEvent = { minute: number; side?: SideId; kind: string; units: UnitId[]; pos?: Vec2; text: string; data?: unknown };
```

La sauvegarde est `{ scenario: id, version, options, seed, état, ordres de chaque tour }`. On peut recharger l'état directement, ou **rejouer** la partie depuis le début pour vérifier l'intégrité.

---

## 4. Esquisse des systèmes (assez pour juger, sans tout détailler)

| Système | Principe V1 |
|---|---|
| **Commande** | Délai = base(niveau) × f(distance au QG / rayon) × f(qualité du commandant) × f(désorganisation), quantifié au sous-pas. Lien au QG : qualité 1 → 0, d'où couleur, puis pointillés, puis clignotement côté rendu |
| **Décomposition QG** | Pure et prévisualisable. Ligne à tenir : répartie au prorata de la valeur de combat entre les enfants de premier échelon, avec une réserve de `reserveFraction`. Attaque : axe principal et soutien, réserve derrière. Mouvement : formation de marche sur route |
| **Mouvement** | Grille de coût par classe de mobilité, **Theta\*** (chemins à angle libre, pas d'escalier visible), lissage. Capacité des ponts et gués par sous-pas, d'où des files d'attente. Vitesse divisée au contact ou de nuit (paramètres `design`) |
| **Front** | Polyligne de largeur bornée [min, max] selon le niveau, l'arme et la posture. Densité = valeur de combat / largeur, calculée dans le moteur et envoyée au rendu |
| **Détection** | Portée par matériel × météo × lumière × dissimulation du terrain. Ligne de vue sur le raster d'altitude augmenté des masques (villages, bosquets, remblai) |
| **Contact** | Deux fronts ennemis à moins de la distance d'engagement. La **largeur engagée** est le recouvrement des deux polylignes projetées l'une sur l'autre, ce qui donne une zone de contact |
| **Combat** | Pour chaque zone et chaque sous-pas : feu de chaque catégorie (blindés, antichars, infanterie) contre chaque classe de cible, selon la tranche de distance (pénétration contre blindage, de face ou de flanc selon l'angle relatif), multiplié par moral × cohésion × (1 − fatigue) × munitions × expérience. Ensuite : rapport de densités et modificateurs (terrain, retranchement, flanc ou revers, attaquant en mouvement), puis une **fonction continue** qui donne le taux de pertes de chaque camp. Ce taux est réparti par matériel selon la vulnérabilité, puis séparé en « endommagé » et « détruit » selon l'excès de pénétration. Viennent ensuite recul, désorganisation et rupture. Tirage stochastique **autour** de la valeur attendue (PRNG) |
| **Artillerie** | Mission de zone. L'effet dépend de la cible (à découvert, retranchée, blindée), de l'observation (cible vue ou non) et de la distance. Pour la contre-batterie, il faut une batterie détectée |
| **Pertes et réparation** | Épaves géolocalisées, récupérées par le camp qui contrôle le terrain (principe 6). Les véhicules « en réparation » reviennent après un délai, via la mécanique optionnelle de l'annexe §3.2 |
| **Influence et front** | Grille de 100 m. Influence = Σ force × décroissance(distance), atténuée par les obstacles. La ligne de front est l'isoligne 0 (marching squares), lissée |
| **Ravitaillement** | Dijkstra multi-sources depuis les sources du camp, à travers le territoire contrôlé, moins cher sur route. Pas de chemin : unité encerclée, munitions et carburant baissent, puis moral et cohésion |
| **Soleil et météo** | Lever et coucher **calculés** (algorithme NOAA, maths déterministes). Visibilité, vitesse et efficacité modulées heure par heure |
| **IA** | Opérative : le plan historique est un fichier de données (phases, axes, échelons, déclencheurs). Chaque tour, elle réévalue l'avancement et les menaces. Tactique : notation par utilité (boucher un trou, contre-attaquer un flanc exposé, engager la réserve). **Elle ne voit qu'un `SideView`** |

---

## 5. Jalons (révisés à partir du §14)

J'ajoute un **jalon 0**, je déplace **sauvegarde et chargement au jalon 4** (c'est peu coûteux dès que l'état est sérialisable, et très utile pour tester ensuite), et je règle un problème d'ordre entre les jalons 3 et 4 (voir la note).

| # | Jalon | C'est fini quand… |
|---|---|---|
| **0** | **Socle** | `npm run dev` ouvre une page Pixi vide. `npm test` passe : PRNG, maths déterministes, géométrie. Les schémas Zod valident un JSON exemple. `npm run validate` vérifie toutes les données. Le dépôt git est en place et poussé |
| **1** | **Carte et rendu** | Altitude téléchargée et cuite (ombrage léger). Toutes les couches de l'annexe §2 sont présentes en GeoJSON : Psel et zones humides, ponts et gués, voie ferrée en remblai, route Belgorod–Prokhorovka, 3 balki, fossé antichar, villages et sovkhozes, cotes nommées. Style « carte de chaîne d'histoire » clair. Pan et zoom à 60 i/s. Pions OTAN des **corps et divisions** (placement provisoire marqué C). Encart de légende |
| **2** | **Données et hiérarchie** | Catalogue de matériel. Ordre de bataille complet des deux camps jusqu'au bataillon, validé, avec provenance. Options de scénario (§7). Valeur de combat calculée. Zoom sémantique animé, ouverture d'une seule formation, sélection (clic, Maj, lasso, double-clic). Panneau d'unité détaillé |
| **3** | **Mouvement et front élastique** | Glisser = ordre de mouvement avec chemin prévisualisé. Tracer une ligne, avec répartition automatique et réserve. Poignées d'étirement. Bande de densité. Enveloppes, liens au QG et leur dégradation. *Un mode « bac à sable » avec un bouton « avancer de 10 min » exécute le mouvement du moteur, en attendant le jalon 4* |
| **4** | **Tour simultané** | Worker, WEGO complet, 6 sous-pas, délais d'ordres, ordres conditionnels, relecture animée (lecture, pause, vitesse), journal. Test de déterminisme (même graine, même empreinte). **Sauvegarde et chargement** |
| **5** | **Combat et territoire** | Contact, combat par catégorie, pertes par matériel (endommagé ou détruit), épaves, reculs, artillerie. Carte d'influence et ligne de front automatique. Info-bulle du rapport de force estimé |
| **6** | **Ravitaillement et commandement** | Chemins de ravitaillement visibles, encerclement, rayon de commandement avec ses malus, réorganisation d'organigramme (§5.4) avec son coût |
| **7** | **Brouillard et IA** | Détection, ligne de vue, dernière position connue. IA soviétique (plan de départ, puis adaptation). IA allemande pour l'option de camp |
| **8** | **Scénario complet** | Conditions de victoire, test de calibration au vert **en statistique sur N graines**, réparation en cours de partie, réglages de performance, finition |

**Note sur l'ordre des jalons 3 et 4.** Le §14 place le mouvement avant le tour simultané, mais un mouvement n'existe vraiment que pendant une résolution. Je ne réordonne pas : je code le mouvement directement dans le moteur dès le jalon 3, et je le pilote par le bac à sable. Le jalon 4 branche ensuite ce même code sur le cycle WEGO.

**Volume estimé** (pour juger la faisabilité du critère « 300 unités ») :
- Allemands : environ 20 bataillons et éléments par division SS × 3, plus des éléments de la 167e DI, soit **environ 65 à 75 éléments manœuvrables**.
- Soviétiques : 5 corps blindés et mécanisés (environ 3 bataillons par brigade), 5 à 6 divisions de fusiliers (9 bataillons chacune), artillerie et régiments d'armée, soit **environ 130 à 160 éléments**.
- Total : **environ 200 à 230 éléments au niveau bataillon**. La cible de 300 laisse de la marge.

---

## 6. Ce qui me semble discutable dans le cahier des charges (§0.4)

1. **Aviation absente.** Le 12 juillet, la Luftwaffe et les VVS ont volé, gênées par la météo (annexe §1). L'aviation pèse dans l'explication des pertes soviétiques. Ne pas la modéliser fausse la calibration, ou oblige à la « cacher » dans d'autres paramètres. → **Q6.**
2. **Calibrer sur une seule bataille, c'est fragile.** Si je règle des coefficients globaux pour obtenir 4 à 6 contre 1 ici, ils risquent d'être faux ailleurs. Je propose : **aucun coefficient propre au scénario**. Le résultat doit venir du terrain, des positions, du matériel et du plan. Le test vérifie une **distribution sur N graines** (par exemple la médiane dans la plage et 80 % des parties dans une plage élargie), pas une partie unique.
3. **La calibration dépend de qui joue les Allemands.** Le test de l'annexe §6 « rejoue le plan historique ». Il faut donc un plan allemand historique joué par l'IA allemande, et pas seulement le plan soviétique. Je l'ajoute aux données (`ai-plan.de.json`).
4. **Un multijoueur en lockstep fragilise le brouillard** (§1.5). À garder en tête au moment de choisir.
5. **Le déterminisme entre navigateurs** demande des maths maison (§1.4). Ce n'est pas un gros coût, mais c'est une contrainte à poser dès le jalon 0.
6. **« Le niveau de commandement suit ce qui est affiché »** : c'est élégant, mais ambigu si l'on donne un ordre à la division puis à un de ses bataillons. Je propose le principe 5 du §2. → **Q11.**
7. **Pions de corps « soviétiques » au dézoom maximal** : le 18e Corps blindé, de la taille d'une division, apparaîtra au même niveau que les divisions SS, ce qui est juste. Au niveau « Corps/Armée », il n'y a que le IIe Corps blindé SS d'un côté, et la 5e Armée blindée de la Garde (avec la 5e Armée de la Garde) de l'autre. Le dézoom maximal montrera donc 2 ou 3 pions : c'est voulu, mais tu dois le savoir.
8. **Positions initiales** : l'annexe donne des secteurs, pas des coordonnées. Presque toutes les positions de départ seront `C` tant que je n'ai pas la carte jointe.

---

## 7. Vérification de l'annexe : cohérences et incohérences relevées

### 7.1 Ce qui est cohérent (bonne nouvelle)
- **LSSAH** : 47 Pz IV + 4 Pz III lang + 1 Pz III kurz + 4 Tiger = **56**. C'est exactement le chiffre de la 4e Armée blindée. Avec 7 Pz III de commandement, 10 StuG et 4 Pz II, on arrive à **77**, le chiffre Wikipédia.
- **Totenkopf** : 54 + 4 + 26 + 10 = **94** ✓. Avec 21 StuG et 7 chars de commandement : **122** ✓. Entre le 11 et le 13, la baisse de 139 à 82 donne bien **57** ✓.
- **Das Reich** : 61 + 27 StuG = 88 ; le chiffre de 95 suppose environ 7 autres engins, probablement des chars de commandement [C].
- **Conclusion** : 211 et 294 **ne se contredisent pas**. Ce sont deux périmètres différents (chars seuls, ou chars + StuG + commandement). La vraie alternative est la **variante 232** (registres du Corps). Je propose de partir par défaut des inventaires détaillés [A] et d'exposer l'option « 232 » (les +21 répartis [C]).
- **5e Armée blindée de la Garde** : 18 тк 144 + 29 тк 223 + 5 гв.мк 176 + 2 гв.тк 139 + 2 тк 81 + 53 гв.тп 40 = **803**, plus « quelques Churchill » du 2 тк, soit environ **808** ✓. C'est cohérent avec le rapport d'armée, mais seulement en comptant le 2 тк à **81** et non à 59 (voir plus bas).

### 7.2 Ce qui ne colle pas (à trancher, chaque point sera exposé en option ou en note)

| # | Point | Problème | Proposition |
|---|---|---|---|
| I1 | 18e Corps, variante « 164 disponibles (64 T-34, 58 T-70, 18 Churchill) » | **64 + 58 + 18 = 140, pas 164** | Garder le tableau du 11/07 à 17:00 [A] par défaut. Signaler l'erreur de somme |
| I2 | 18e Corps, « T-34 en réparation » | Total du corps : 5, mais seulement 2 attribués (110e Brigade) | 3 au niveau du corps [C] |
| I3 | 18e Corps, « en route » (26 T-34, 5 T-70, 2 Churchill) | Non attribués aux brigades | Renforts arrivant en cours de journée ? Heure inconnue → Q7 |
| I4 | 29e Corps, 25e Brigade : « 1 KV, 1 SU-122, 1 SU-76 » | Le KV n'est dans aucun total. Les SU-122 et SU-76 feraient 12 et 9 s'ils s'ajoutaient au 1446e | Le KV en plus [C]. Les SU sont considérés comme rattachés depuis le 1446e (total 11 et 8) |
| I5 | 2e Corps blindé | 35 T-34 + 46 T-70 = 81 (le 11 à 17:00) **contre 59 opérationnels le 12** (rapport d'armée) | Option de scénario. Défaut proposé : **59** (chiffre du jour même), réparti au prorata [C] |
| I6 | Das Reich, répartition par type | Absente | Prorata imposé par l'annexe : **Pz III kurz 1, Pz III lang 34, Pz IV lang 17, Tiger 1, T-34 8 = 61** [C] |
| I7 | LSSAH, Pz IV par compagnie | 6e compagnie = 7 [A], le reste inconnu | 5e : 13, 6e : 7, 7e : 13, 8e : 12, état-major du bataillon : 2 [C] |
| I8 | Totenkopf, Tiger | 10 (+1 dans le rapport du 12) + 1 Tiger de commandement | Option « 10 / 11 » |
| I9 | 31e Brigade blindée, T-70 | Témoignage : 39 au matin. Rapport : 38 le 11 à 16:00 | Garder 38 [A]. Le témoignage reste en note |
| I10 | Heures de la chronologie | Seul « 11:15 » est marqué heure de Berlin. Les autres (08:30 « Stal ! ») sont probablement à l'heure de Moscou | Q3 |
| I11 | Lever et coucher du soleil | J'ai calculé (algorithme NOAA, à vérifier) : **lever 04:32, coucher 20:45 heure de Moscou** (03:32 / 19:45 heure de Berlin), en supposant Moscou = UTC+3 et Berlin = UTC+2 (heure d'été 1943), soit +1 h comme l'indique l'annexe | Calcul fait dans le moteur. L'estimation de l'annexe (04:00 / 20:30) est remplacée |
| I12 | 42e Division de fusiliers de la Garde | 32e ou 33e Corps de fusiliers de la Garde ? | Les deux rattachements possibles, en note C. Sans effet sur le jeu tant que les corps de fusiliers ne sont pas manœuvrables |

### 7.3 Données absentes dont j'ai besoin (je ne les invente pas : je les marque C ou je te les demande)
- Artillerie de corps et d'armée des deux camps (Nebelwerfer, artillerie de la 5e Armée blindée de la Garde, celle de la préparation de 08:00). → Q8
- Effectifs humains : organigrammes théoriques 1943 réduits par un taux d'usure. → Q9
- Données techniques du matériel : blindage et pénétration bien documentés ailleurs, mais hors annexe, donc marqués C.
- Positions précises des trois balki, du fossé antichar et des ponts et gués de la Psel. → carte jointe.

---

## 8. Questions (par ordre de priorité)

**Bloquantes avant le jalon 1**
- **Q1 — Images.** Peux-tu renvoyer les miniatures de référence et la carte de la bataille ? Elles ne sont pas arrivées.
- **Q2 — Sources de carte.** OSM et OpenTopoMap sont bloqués dans cet environnement. Préfères-tu (a) que je demande l'autorisation des hôtes `overpass-api.de` et `tile.opentopomap.org` au démarrage du jalon 1, (b) fournir toi-même des coordonnées ou un GeoJSON, ou (c) que je numérise uniquement d'après ta carte et le relief SRTM (accessible) ?
- **Q3 — Fuseau horaire de référence.** Je propose de tout stocker en UTC et d'afficher au choix. Mais la fenêtre « 05:00 → 22:00 », dans quel fuseau ? À l'heure de Moscou, les deux derniers tours sont de nuit (coucher à 20:45). À l'heure de Berlin, la partie va de 06:00 à 23:00 heure de Moscou. Et l'affichage par défaut : l'heure du camp joué ?
- **Q4 — Dépôt git.** Cette session n'a pas de dépôt, et le conteneur est éphémère. Sur quel dépôt GitHub dois-je travailler ? Ou bien veux-tu que je crée `owner/nom` ?

**Données et modélisation**
- **Q5 — Statut `"design"`.** Tu valides l'ajout de ce niveau de confiance pour les paramètres de jeu, distinct de A, B et C ?
- **Q6 — Aviation.** Module abstrait en V1 (sorties par heure et par camp, limitées par la météo, chiffres en C) ou reporté ? Sans aviation, la calibration est moins honnête.
- **Q7 — Forces qui entrent ou sortent.** Le 5e Corps mécanisé de la Garde « en réserve » : l'IA peut-elle l'engager, et sous quelles conditions ? Le détachement Trufanov, le 53e Régiment de chars de la Garde et la 26e Brigade blindée de la Garde partis au sud : absents dès le départ, ou retirés à une heure donnée (laquelle) ? Les blindés « en route » du 18e Corps : renforts, et à quelle heure ?
- **Q8 — Artillerie non divisionnaire.** Peux-tu compléter l'annexe ? Sinon, je modélise une artillerie de corps et d'armée en C avec un volume « plausible » clairement signalé, ou je n'en mets pas.
- **Q9 — Usure des effectifs.** Quel taux par défaut appliquer aux organigrammes théoriques ? Un paramètre par camp, ou par division ?
- **Q10 — Valeurs par défaut des options.** Allemands : inventaires détaillés (défaut) ou variante 232. 2e Corps blindé : 59 (défaut) ou 81. Totenkopf : 10 ou 11 Tiger. D'accord avec ces choix ?

**Interaction et présentation**
- **Q11 — Priorité des ordres.** Un ordre direct à un bataillon remplace sa part de l'ordre de sa division (principe 5) : d'accord ?
- **Q12 — Langue.** Interface en français. Désignations sur les pions : style « miniature » en abréviations courtes à l'anglaise (« 181 tbr », « SS-PzGR 2 »), ou en français (« 181e br. bl. ») ? Noms de lieux : translittération française (Prokhorovka, Oktiabrski) avec le russe dans l'info-bulle ?
- **Q13 — Plateforme.** Ordinateur avec souris et clavier uniquement en V1 ? Le clic droit glissé pour la ligne n'existe pas sur tablette.
- **Q14 — Symbole des corps blindés soviétiques.** Je propose d'afficher `XXX` (désignation réelle), tout en les traitant au niveau division pour le zoom. D'accord ?

---

## 9. Ce que je ferai dès ta validation
Jalon 0 (socle), puis jalon 1. Le jalon 1 peut commencer avec le relief SRTM et les positions approximatives tirées du texte de l'annexe (tout en C). Je le recalerai quand j'aurai la carte.
