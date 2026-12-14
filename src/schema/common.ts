/**
 * Types communs et provenance (CONCEPTION_V1 §3.1, décision Q5).
 * Les types TypeScript sont inférés des schémas Zod : une seule source de vérité.
 */
import { z } from "zod";

/** A = archives publiées, B = synthèse cohérente, C = estimation à remplacer, design = paramètre de jeu. */
export const Confidence = z.enum(["A", "B", "C", "design"]);
export type Confidence = z.infer<typeof Confidence>;

/** Clé dans un fichier sources.json. */
export const SourceId = z.string().regex(/^[a-z0-9][a-z0-9._-]*$/, "identifiant de source : minuscules, chiffres, . _ -");
export type SourceId = z.infer<typeof SourceId>;

const provShape = {
  confidence: Confidence,
  source: z.array(SourceId).min(1).optional(),
  note: z.string().min(1).optional(),
};

/**
 * Règles de provenance :
 * - `C` exige une `note` (ce qui est estimé et pourquoi) ;
 * - `A` et `B` exigent au moins une `source` (une donnée historique se cite).
 */
function checkProvenance(p: { confidence: Confidence; source?: string[] | undefined; note?: string | undefined }, ctx: z.RefinementCtx): void {
  if (p.confidence === "C" && !p.note) {
    ctx.addIssue({ code: "custom", path: ["note"], message: "confidence « C » : une note est obligatoire (ce qui est estimé, et pourquoi)" });
  }
  if ((p.confidence === "A" || p.confidence === "B") && !p.source) {
    ctx.addIssue({ code: "custom", path: ["source"], message: `confidence « ${p.confidence} » : au moins une source est obligatoire` });
  }
}

export const Provenance = z.strictObject(provShape).superRefine(checkProvenance);
export type Provenance = z.infer<typeof Provenance>;

/** Une valeur accompagnée de sa provenance. */
export function sourced<T extends z.ZodType>(value: T) {
  return z.strictObject({ value, ...provShape }).superRefine(checkProvenance);
}
export const SourcedNumber = sourced(z.number());
export type SourcedNumber = z.infer<typeof SourcedNumber>;
export const SourcedNumbers = sourced(z.array(z.number()));
export type SourcedNumbers = z.infer<typeof SourcedNumbers>;

export const Meters = z.number();
export const Km = z.number().nonnegative();
export const Minutes = z.number();
/** Degrés : 0 = nord, sens horaire. */
export const Deg = z.number();

/** Repère local : x vers l'est, y vers le nord, en mètres ; origine = scenario.map.origin. */
export const Vec2 = z.strictObject({ x: z.number(), y: z.number() });
export type Vec2 = z.infer<typeof Vec2>;
export const Polyline = z.array(Vec2).min(2);
export type Polyline = z.infer<typeof Polyline>;
/** Anneau extérieur puis trous ; chaque anneau a au moins 3 sommets (premier point non répété). */
export const Polygon = z.array(z.array(Vec2).min(3)).min(1);
export type Polygon = z.infer<typeof Polygon>;

export const SideId = z.enum(["DE", "SU"]);
export type SideId = z.infer<typeof SideId>;

/** Identifiants hiérarchiques en minuscules, ex. "de.lssah.pzr1.ii". */
export const UnitId = z.string().regex(/^[a-z0-9][a-z0-9._-]*$/);
export type UnitId = z.infer<typeof UnitId>;
export const EquipmentId = z.string().regex(/^[a-z0-9][a-z0-9_]*$/);
export type EquipmentId = z.infer<typeof EquipmentId>;
export const TerrainTypeId = z.string().regex(/^[a-z][a-zA-Z0-9_]*$/);
export type TerrainTypeId = z.infer<typeof TerrainTypeId>;

/** Classes de mobilité (vitesses, franchissements, coût de chemin). */
export const MobilityClass = z.enum(["tracked_heavy", "tracked_medium", "tracked_light", "halftrack", "wheeled", "towed", "foot"]);
export type MobilityClass = z.infer<typeof MobilityClass>;
