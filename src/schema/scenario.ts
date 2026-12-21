/** Scénario (CONCEPTION_V1 §3.6, décisions Q3, Q5, Q6, Q7, Q9). */
import { z } from "zod";
import { EquipmentId, MobilityClass, Polyline, Provenance, SideId, sourced, SourcedNumber, UnitId, Vec2 } from "./common";
import { EquipmentCategory } from "./equipment";
import { Condition, Echelons } from "./orders";
import { Branch, LevelDef, UnitDef, UnitState } from "./units";

export const WeatherHour = z.strictObject({
  /** Indice de tour (0 = premier tour). */
  turn: z.number().int().nonnegative(),
  cloud: z.enum(["clear", "scattered", "low", "overcast"]),
  precip: z.enum(["none", "rain", "thunderstorm"]),
  visibility_km: z.number().positive(),
  ground: z.enum(["dry", "wet", "mud"]),
  /** Facteur 0..1 appliqué aux sorties aériennes (module aviation, décision Q6). */
  airOps: z.number().min(0).max(1),
  prov: Provenance,
});
export type WeatherHour = z.infer<typeof WeatherHour>;

export const OobPatch = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("setEquipment"), unit: UnitId, equipment: EquipmentId, operational: z.number().int().nonnegative() }),
  z.strictObject({ op: z.literal("removeUnit"), unit: UnitId }),
  z.strictObject({ op: z.literal("addUnit"), unit: UnitId, def: UnitDef, state: UnitState.partial().optional() }),
  /** Remplace une ligne d'inventoire constaté (choix entre sources divergentes). */
  z.strictObject({ op: z.literal("setInventory"), unit: UnitId, equipment: EquipmentId, value: z.number().int().nonnegative() }),
]);
export type OobPatch = z.infer<typeof OobPatch>;

export const ScenarioOption = z.strictObject({
  id: z.string(),
  label: z.string(),
  default: z.string(),
  choices: z.array(z.strictObject({ id: z.string(), label: z.string(), prov: Provenance, patches: z.array(OobPatch) })).min(2),
}).refine((o) => o.choices.some((c) => c.id === o.default), "la valeur par défaut doit être l'un des choix");
export type ScenarioOption = z.infer<typeof ScenarioOption>;

export const Objective = z.strictObject({
  id: z.string(),
  /** Identifiant d'un lieu nommé du terrain (NamedPlace) ; la position en découle. */
  place: z.string(),
  radius_m: z.number().positive(),
  points: z.record(SideId, z.number()),
  initialController: SideId.nullable(),
  prov: Provenance,
});
export type Objective = z.infer<typeof Objective>;

export const Reinforcement = z.strictObject({
  unit: UnitId, arrive: Condition, entry: Vec2,
  /** Option de scénario qui active ce renfort (ex. blindés « en route » du 18e Corps blindé, décision Q7). */
  enabledBy: z.strictObject({ option: z.string(), choice: z.string() }).optional(),
  prov: Provenance,
});

export const SupplySource = z.strictObject({
  side: SideId,
  kind: z.enum(["edge", "road", "depot"]),
  geometry: z.union([Polyline, Vec2]),
  throughput: z.number().positive().optional(),
  prov: Provenance,
});

export const TimeZoneDef = z.strictObject({
  id: z.string(),
  label: z.string(),
  /** Décalage fixe par rapport à UTC pour la date du scénario (pas de base horaire du navigateur). */
  utcOffset_min: z.number().int(),
  prov: Provenance,
});

export const Clock = z.strictObject({
  /** Instant UTC du début du premier tour (stockage en UTC, décision Q3). */
  startUTC: z.iso.datetime(),
  turns: z.number().int().positive(),
  turnDuration_min: z.number().int().positive(),
  substeps: z.number().int().positive(),
  zones: z.array(TimeZoneDef).min(1),
  /** Fuseau des rapports de chaque camp (Allemands : Berlin ; Soviétiques : Moscou). */
  sideZone: z.record(SideId, z.string()),
  /** Affichage par défaut : fuseau du camp joué, ou un fuseau fixe. Réglable en jeu. */
  displayZone: z.string(),
  /** Coordonnées utilisées pour le calcul du lever et du coucher du soleil (algorithme NOAA). */
  sunReference: z.strictObject({ lat: z.number(), lon: z.number() }),
}).superRefine((c, ctx) => {
  if (c.turnDuration_min % c.substeps !== 0) ctx.addIssue({ code: "custom", path: ["substeps"], message: "la durée du tour doit être un multiple du nombre de sous-pas" });
  const ids = new Set(c.zones.map((z) => z.id));
  for (const [side, zid] of Object.entries(c.sideZone)) {
    if (!ids.has(zid)) ctx.addIssue({ code: "custom", path: ["sideZone", side], message: `fuseau inconnu : ${zid}` });
  }
  if (c.displayZone !== "playerSide" && !ids.has(c.displayZone)) ctx.addIssue({ code: "custom", path: ["displayZone"], message: `fuseau inconnu : ${c.displayZone}` });
});
export type Clock = z.infer<typeof Clock>;

export const Scale = z.strictObject({
  /** Niveau le plus bas qui se manœuvre (bataillon en V1). */
  maneuverLevel: z.number().int().min(0),
  levels: z.array(LevelDef).min(1),
  /** Distance d'engagement par arme ; la clé "default" est obligatoire. */
  engagementRange_m: z.record(z.string(), z.number().positive()).superRefine((r, ctx) => {
    if (!("default" in r)) ctx.addIssue({ code: "custom", message: "engagementRange_m : clé « default » obligatoire" });
    for (const k of Object.keys(r)) if (k !== "default" && !Branch.safeParse(k).success) ctx.addIssue({ code: "custom", path: [k], message: `arme inconnue : ${k}` });
  }),
  /** Pas des grilles internes invisibles (coût, influence, ligne de vue). */
  gridCell_m: z.number().positive(),
  /**
   * Vitesse de marche d'une unité (km/h) par classe de mobilité, sur route et en tout-terrain (C §9.1). Les vitesses du
   * catalogue sont celles des engins ; celles-ci, plus basses, sont celles d'une colonne. Multipliées ensuite par le terrain.
   */
  marchRate_kmh: z.strictObject({
    rates: z.record(MobilityClass, z.strictObject({ road: z.number().positive(), offroad: z.number().positive() })),
    prov: Provenance,
  }),
  prov: Provenance,
}).superRefine((s, ctx) => {
  s.levels.forEach((l, i) => {
    if (l.level !== i) ctx.addIssue({ code: "custom", path: ["levels", i, "level"], message: `niveaux attendus dans l'ordre 0..n (trouvé ${l.level} en position ${i})` });
  });
  if (s.maneuverLevel >= s.levels.length) ctx.addIssue({ code: "custom", path: ["maneuverLevel"], message: "niveau de manœuvre inexistant" });
});

const range = z.strictObject({ min: z.number(), max: z.number(), prov: Provenance }).refine((r) => r.min <= r.max, "min ≤ max");

export const CalibrationTargets = z.strictObject({
  /** Rapport des pertes blindées SU / DE (endommagés + détruits). */
  armorLossRatio_SU_DE: range,
  deArmorDamagedOrDestroyed: range,
  suArmorDamagedOrDestroyed: range,
  suArmorIrrecoverable: SourcedNumber.optional(),
  deCasualties: SourcedNumber,
  suCasualties: SourcedNumber,
  suKilledMissing: SourcedNumber.optional(),
  /** Pertes définitives allemandes : « très peu ». */
  deIrrecoverableMax: SourcedNumber,
  noDecisiveBreakthrough: z.literal(true),
  /** Nombre de parties simulées pour le test statistique. */
  seeds: z.number().int().positive(),
  /** Part minimale des parties dans les plages (ex. 0.8). */
  passFraction: z.number().min(0).max(1),
  details: z.array(z.strictObject({ id: z.string(), label: z.string(), value: sourced(z.number()) })).optional(),
});
export type CalibrationTargets = z.infer<typeof CalibrationTargets>;

export const Victory = z.strictObject({
  lossWeights: z.partialRecord(z.union([EquipmentCategory, z.literal("personnel")]), z.number().nonnegative()),
  encircledPenalty: z.number().nonnegative(),
  thresholds: z.strictObject({ decisive: z.number(), marginal: z.number() }),
  prov: Provenance,
});

export const SideConfig = z.strictObject({
  name: z.string(),
  /** Couleur de fond des pions (partie C §12). */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  supplySources: z.array(SupplySource),
  reinforcements: z.array(Reinforcement),
  withdrawals: z.array(z.strictObject({ unit: UnitId, at: Condition, prov: Provenance })),
  /** Fichier du plan d'IA (ai-plan.de.json, ai-plan.su.json). */
  aiPlan: z.string(),
  /** Doctrine (design) : parts des échelons par défaut en défense et en attaque. */
  doctrine: z.strictObject({
    defend: Echelons, attack: Echelons,
    /** Initiative des unités par défaut (demande du 2026-12-21) : aucune, limitée ou large ; rayon des réactions larges (m). */
    initiative: z.enum(["none", "limited", "broad"]).optional(), initiativeRadius_m: z.number().positive().optional(),
    prov: Provenance,
  }).optional(),
  /** État moral et physique de départ (0..100), par défaut pour le camp puis par division. */
  conditionDefault: z.strictObject({ morale: z.number().min(0).max(100), fatigue: z.number().min(0).max(100), experience: z.number().min(0).max(100), cohesion: z.number().min(0).max(100), prov: Provenance }).optional(),
  conditionByDivision: z.record(UnitId, z.strictObject({ morale: z.number().min(0).max(100), fatigue: z.number().min(0).max(100), experience: z.number().min(0).max(100), cohesion: z.number().min(0).max(100), prov: Provenance })).optional(),
  /** Usure des effectifs par défaut du camp (décision Q9) ; surchargée par division. */
  attritionDefault: sourced(z.number().min(0).max(1)).optional(),
  attritionByDivision: z.record(UnitId, sourced(z.number().min(0).max(1))).optional(),
});

/** Fichier scenario.json (l'ordre de bataille est dans oob.*.json). */
export const ScenarioFile = z.strictObject({
  $schema: z.string().optional(),
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  version: z.string(),
  date: z.iso.date(),
  clock: Clock,
  scale: Scale,
  map: z.strictObject({
    /** Fichiers éditables (GeoJSON WGS84) et dossier des données cuites, relatifs au dossier du scénario. */
    terrain: z.string(),
    deployment: z.string(),
    baked: z.string(),
    /** Types de terrain partagés, relatif à data/. */
    terrainTypes: z.string(),
    /** Origine de la projection locale (Transverse Mercator). */
    origin: z.strictObject({ lat: z.number(), lon: z.number() }),
    /** Emprise jouable en mètres locaux. */
    extent_m: z.strictObject({ minX: z.number(), minY: z.number(), maxX: z.number(), maxY: z.number() }),
    elevation: z.strictObject({
      source: z.literal("aws-terrarium"), zoom: z.number().int().min(8).max(15), cellSize_m: z.number().positive(),
    }),
    prov: Provenance,
  }),
  weather: z.array(WeatherHour),
  sides: z.record(SideId, SideConfig),
  defaultPlayerSide: SideId,
  options: z.array(ScenarioOption),
  objectives: z.array(Objective),
  victory: Victory.optional(),
  calibration: CalibrationTargets,
}).superRefine((s, ctx) => {
  s.weather.forEach((w, i) => {
    if (w.turn !== i) ctx.addIssue({ code: "custom", path: ["weather", i, "turn"], message: `tours attendus dans l'ordre 0..n (trouvé ${w.turn})` });
  });
  if (s.weather.length > 0 && s.weather.length !== s.clock.turns) {
    ctx.addIssue({ code: "custom", path: ["weather"], message: `${s.clock.turns} heures de météo attendues (une par tour), ${s.weather.length} trouvées` });
  }
});
export type ScenarioFile = z.infer<typeof ScenarioFile>;
