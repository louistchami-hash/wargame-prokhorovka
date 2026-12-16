/**
 * Fichiers géographiques éditables (GeoJSON WGS84, RFC 7946) : terrain et déploiement.
 * Ils sont projetés en mètres et « cuits » par `npm run bake` (tools/bake-terrain.ts).
 */
import { z } from "zod";
import { Provenance, SideId, UnitId, Vec2 } from "./common";
import { CrossingType, LinearTypeEffects, NamedPlace, TerrainTypeEffects } from "./terrain";
import { Posture } from "./units";

/** Position GeoJSON [longitude, latitude]. */
const Position = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
/** Anneau fermé (premier point = dernier point), au moins 4 positions. */
const LinearRing = z.array(Position).min(4).refine((r) => r[0]![0] === r[r.length - 1]![0] && r[0]![1] === r[r.length - 1]![1], "anneau non fermé");

const PointGeom = z.strictObject({ type: z.literal("Point"), coordinates: Position });
const LineGeom = z.strictObject({ type: z.literal("LineString"), coordinates: z.array(Position).min(2) });
const PolygonGeom = z.strictObject({ type: z.literal("Polygon"), coordinates: z.array(LinearRing).min(1) });
const MultiPolygonGeom = z.strictObject({ type: z.literal("MultiPolygon"), coordinates: z.array(z.array(LinearRing).min(1)).min(1) });

const Names = z.strictObject({ ru: z.string().optional(), de: z.string().optional(), fr: z.string().optional() });
const FeatureId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "identifiant : minuscules, chiffres et tirets");

const AreaProps = z.strictObject({ id: FeatureId, layer: z.literal("area"), type: z.string(), name: z.string().optional(), names: Names.optional(), prov: Provenance });
const LineProps = z.strictObject({
  id: FeatureId, layer: z.literal("line"), type: z.string(), name: z.string().optional(), names: Names.optional(),
  width_m: z.number().positive().optional(), prov: Provenance,
});
const CrossingProps = z.strictObject({
  id: FeatureId, layer: z.literal("crossing"), type: CrossingType, lineId: FeatureId, name: z.string().optional(),
  capacity_perSubstep: z.number().int().positive(), maxBridgeClass_t: z.number().positive().optional(), owner: SideId.optional(), prov: Provenance,
});
const PlaceProps = z.strictObject({
  id: FeatureId, layer: z.literal("place"), kind: NamedPlace.shape.kind, name: z.string(), names: Names.optional(),
  elevation_m: z.number().optional(), prov: Provenance,
});

export const TerrainGeoFeature = z.union([
  z.strictObject({ type: z.literal("Feature"), properties: AreaProps, geometry: z.union([PolygonGeom, MultiPolygonGeom]) }),
  z.strictObject({ type: z.literal("Feature"), properties: LineProps, geometry: LineGeom }),
  z.strictObject({ type: z.literal("Feature"), properties: CrossingProps, geometry: PointGeom }),
  z.strictObject({ type: z.literal("Feature"), properties: PlaceProps, geometry: PointGeom }),
]);
export type TerrainGeoFeature = z.infer<typeof TerrainGeoFeature>;

export const TerrainGeoJson = z.strictObject({
  type: z.literal("FeatureCollection"),
  name: z.string().optional(),
  description: z.string().optional(),
  features: z.array(TerrainGeoFeature),
}).superRefine((fc, ctx) => {
  const ids = new Set<string>();
  const lines = new Set(fc.features.filter((f) => f.properties.layer === "line").map((f) => f.properties.id));
  fc.features.forEach((f, i) => {
    if (ids.has(f.properties.id)) ctx.addIssue({ code: "custom", path: ["features", i, "properties", "id"], message: `identifiant en double : ${f.properties.id}` });
    ids.add(f.properties.id);
    if (f.properties.layer === "crossing" && !lines.has(f.properties.lineId)) {
      ctx.addIssue({ code: "custom", path: ["features", i, "properties", "lineId"], message: `ligne franchie inconnue : ${f.properties.lineId}` });
    }
  });
});
export type TerrainGeoJson = z.infer<typeof TerrainGeoJson>;

/** Types de terrain partagés par tous les scénarios (data/terrain/terrain-types.json). */
export const TerrainTypesFile = z.strictObject({
  $schema: z.string().optional(),
  defaultArea: z.string(),
  areas: z.array(TerrainTypeEffects).min(1),
  lines: z.array(LinearTypeEffects).min(1),
}).superRefine((t, ctx) => {
  const ids = new Set<string>();
  [...t.areas, ...t.lines].forEach((x) => {
    if (ids.has(x.id)) ctx.addIssue({ code: "custom", message: `type en double : ${x.id}` });
    ids.add(x.id);
  });
  if (!t.areas.some((a) => a.id === t.defaultArea)) ctx.addIssue({ code: "custom", path: ["defaultArea"], message: `type par défaut inconnu : ${t.defaultArea}` });
});
export type TerrainTypesFile = z.infer<typeof TerrainTypesFile>;

/** Déploiement initial (deployment.geojson) : position des QG de formation, provisoire jusqu'au jalon 2. */
export const DeploymentGeoJson = z.strictObject({
  type: z.literal("FeatureCollection"),
  name: z.string().optional(),
  description: z.string().optional(),
  features: z.array(z.strictObject({
    type: z.literal("Feature"),
    properties: z.strictObject({ unit: UnitId, role: z.literal("hq"), posture: Posture.optional(), prov: Provenance }),
    geometry: PointGeom,
  })),
}).superRefine((fc, ctx) => {
  const seen = new Set<string>();
  fc.features.forEach((f, i) => {
    const k = `${f.properties.unit}/${f.properties.role}`;
    if (seen.has(k)) ctx.addIssue({ code: "custom", path: ["features", i], message: `placement en double : ${k}` });
    seen.add(k);
  });
});
export type DeploymentGeoJson = z.infer<typeof DeploymentGeoJson>;

/** Déploiement cuit, en mètres locaux. */
export const DeploymentBaked = z.strictObject({
  placements: z.array(z.strictObject({ unit: UnitId, role: z.literal("hq"), pos: Vec2, posture: Posture.optional(), prov: Provenance })),
  meta: z.strictObject({ sourcesHash: z.string(), generator: z.string() }),
});
export type DeploymentBaked = z.infer<typeof DeploymentBaked>;
