/** Terrain (CONCEPTION_V1 §3.3) : effets des types de terrain et données cuites. */
import { z } from "zod";
import { MobilityClass, Polygon, Polyline, Provenance, SideId, TerrainTypeId, Vec2 } from "./common";

const ratio = z.number().min(0).max(1);

export const TerrainTypeEffects = z.strictObject({
  id: TerrainTypeId,
  label: z.string(),
  /** Multiplicateur de vitesse par classe de mobilité (0 = infranchissable). */
  speed: z.record(MobilityClass, z.number().min(0)),
  /** Réduction des pertes. */
  cover: z.strictObject({ direct: ratio, indirect: ratio }),
  concealment: ratio,
  losHeight_m: z.number().min(0),
  defenseMod: z.number().positive(),
  supplyCost: z.number().positive(),
  influenceBlock: ratio,
  prov: Provenance,
});
export type TerrainTypeEffects = z.infer<typeof TerrainTypeEffects>;

export const LinearTypeId = z.string().regex(/^[a-z][a-z0-9_]*$/);

export const LinearTypeEffects = z.strictObject({
  id: LinearTypeId, // river, stream, road_main, road_dirt, railway, rail_embankment, at_ditch…
  label: z.string(),
  crossing: z.record(MobilityClass, z.strictObject({ allowed: z.boolean(), time_min: z.number().min(0), disorg: z.number().min(0).max(100) })),
  along: z.record(MobilityClass, z.number().min(0)).optional(),
  losHeight_m: z.number().min(0).optional(),
  engineersNegate: z.boolean().optional(),
  prov: Provenance,
});
export type LinearTypeEffects = z.infer<typeof LinearTypeEffects>;

/** Point de franchissement d'un obstacle linéaire (rivière, remblai). */
export const CrossingType = z.enum(["bridge", "ford", "pontoon", "levelCrossing"]);
export type CrossingType = z.infer<typeof CrossingType>;

const Names = z.strictObject({ ru: z.string().optional(), de: z.string().optional(), fr: z.string().optional() });

export const TerrainFeature = z.discriminatedUnion("kind", [
  z.strictObject({ id: z.string(), kind: z.literal("area"), type: TerrainTypeId, geometry: Polygon, name: z.string().optional(), names: Names.optional(), prov: Provenance }),
  z.strictObject({ id: z.string(), kind: z.literal("line"), type: LinearTypeId, geometry: Polyline, width_m: z.number().positive().optional(), name: z.string().optional(), names: Names.optional(), prov: Provenance }),
  z.strictObject({
    id: z.string(), kind: z.literal("crossing"), type: CrossingType, pos: Vec2, lineId: z.string(), name: z.string().optional(),
    capacity_perSubstep: z.number().int().positive(), maxBridgeClass_t: z.number().positive().optional(), owner: SideId.optional(), prov: Provenance,
  }),
]);
export type TerrainFeature = z.infer<typeof TerrainFeature>;

export const NamedPlace = z.strictObject({
  id: z.string(),
  /** Translittération française (décision Q12). */
  name: z.string(),
  names: Names.optional(),
  kind: z.enum(["height", "village", "sovkhoz", "kolkhoz", "town", "station", "other"]),
  pos: Vec2,
  elevation_m: z.number().optional(),
  prov: Provenance,
});
export type NamedPlace = z.infer<typeof NamedPlace>;

/**
 * Fichier du raster d'altitude (baked/elevation.json) : int16 petit-boutiste encodés en base64, en décimètres.
 * Du texte plutôt qu'un binaire ou une image : exact, et servi par tout hébergement statique (aperçu publié compris).
 */
export const ElevationFile = z.strictObject({
  format: z.literal("int16le-base64"),
  unit: z.literal("dm"),
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
  data: z.string().regex(/^[A-Za-z0-9+/]*={0,2}$/, "base64 invalide"),
}).refine((f) => Math.floor((f.data.length * 3) / 4) - (f.data.endsWith("==") ? 2 : f.data.endsWith("=") ? 1 : 0) === f.cols * f.rows * 2,
  "la taille décodée ne correspond pas à cols × rows × 2 octets");
export type ElevationFile = z.infer<typeof ElevationFile>;

export const TerrainData = z.strictObject({
  origin: z.strictObject({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }),
  bounds: z.strictObject({ minX: z.number(), minY: z.number(), maxX: z.number(), maxY: z.number() }),
  /** Raster d'altitude : int16 en décimètres, petit-boutiste, rangées du nord au sud, colonnes d'ouest en est ; centre de la cellule (0,0) en (minX + c/2, maxY − c/2). */
  elevation: z.strictObject({
    file: z.string(), cellSize_m: z.number().positive(), cols: z.number().int().positive(), rows: z.number().int().positive(),
    format: z.literal("int16_dm"), min_m: z.number(), max_m: z.number(), prov: Provenance,
  }),
  types: z.strictObject({ areas: z.array(TerrainTypeEffects), lines: z.array(LinearTypeEffects) }),
  defaultArea: TerrainTypeId,
  features: z.array(TerrainFeature),
  places: z.array(NamedPlace),
  /** Empreinte des fichiers sources : la validation signale une cuisson périmée. */
  meta: z.strictObject({ sourcesHash: z.string(), generator: z.string() }),
});
export type TerrainData = z.infer<typeof TerrainData>;
