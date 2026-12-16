/** Unités (CONCEPTION_V1 §3.4) : définition statique, état dynamique, niveaux d'organisation. */
import { z } from "zod";
import { Deg, EquipmentId, Polyline, Provenance, SideId, sourced, UnitId, Vec2 } from "./common";

export const Branch = z.enum([
  "panzer", "panzergrenadier", "tank", "heavyTank", "motorRifle", "mechanized",
  "rifle", "infantry", "airborne", "artillery", "rocketArtillery", "spArtillery", "antitank",
  "assaultGun", "recon", "engineer", "antiair", "motorcycle", "signals", "hq",
]);
export type Branch = z.infer<typeof Branch>;

/** Libellé historique (affichage) ; distinct du niveau moteur `level` (principe 2). */
export const Designation = z.enum([
  "army", "corps", "tankCorps", "mechCorps", "rifleCorps", "division",
  "regiment", "brigade", "battalion", "abteilung", "detachment", "company",
]);
export type Designation = z.infer<typeof Designation>;

export const SizeSymbol = z.enum(["I", "II", "III", "X", "XX", "XXX", "XXXX"]);
export type SizeSymbol = z.infer<typeof SizeSymbol>;

export const Posture = z.enum(["attack", "advance", "defend", "holdFirm", "delay", "withdraw", "reserve", "march"]);
export type Posture = z.infer<typeof Posture>;

export const Commander = z.strictObject({
  name: z.string(), rank: z.string(), skill: sourced(z.number().min(0).max(100)).optional(), prov: Provenance,
});

export const UnitDef = z.strictObject({
  id: UnitId,
  /** Nom complet en français (panneau d'unité). */
  name: z.string().min(1),
  /** Abréviation d'origine courte sur le pion (décision Q12) : « LSSAH », « SS-PzGR 2 », « 181 tbr ». */
  shortName: z.string().min(1),
  side: SideId,
  designation: Designation,
  sizeSymbol: SizeSymbol,
  level: z.number().int().min(0),
  branch: Branch,
  motorized: z.boolean(),
  originalParentId: UnitId.nullable(),
  isHQ: z.boolean(),
  hqOf: UnitId.optional(),
  commander: Commander.optional(),
  companies: z.array(z.strictObject({
    id: z.string(), name: z.string(), equipment: z.record(EquipmentId, z.number().int().nonnegative()), prov: Provenance,
  })).optional(),
  toeRef: z.string().optional(),
  display: z.strictObject({ color: z.string().optional(), stripe: z.string().optional() }).optional(),
  prov: Provenance,
});
export type UnitDef = z.infer<typeof UnitDef>;

const count = z.number().int().nonnegative();
export const EquipStock = z.strictObject({
  operational: count, damaged: count, inRepair: count, destroyed: count, captured: count.optional(),
});
export type EquipStock = z.infer<typeof EquipStock>;

const pct = z.number().min(0).max(100);

export const UnitState = z.strictObject({
  id: UnitId,
  parentId: UnitId.nullable(),
  // Uniquement pour les éléments manœuvrables.
  pos: Vec2.optional(),
  facing: Deg.optional(),
  /**
   * Zone de responsabilité (C §6 révisé) : surface tenue, avec sa largeur face à l'ennemi et sa profondeur. Seulement pour
   * un élément qui défend une zone ; la densité se calcule sur cette surface.
   */
  zone: z.strictObject({ ring: Polyline, facing: Deg, width_km: z.number().nonnegative(), depth_km: z.number().nonnegative(), area_km2: z.number().nonnegative() }).optional(),
  path: Polyline.optional(),
  // Pour tous.
  posture: Posture,
  equipment: z.record(EquipmentId, EquipStock),
  personnel: z.strictObject({ present: count, killed: count, wounded: count, missing: count }),
  morale: pct, fatigue: pct, experience: pct, cohesion: pct,
  disorganization: pct,
  entrenchment: z.number().min(0).max(1),
  supply: z.strictObject({ ammo: pct, fuel: pct, inSupply: z.boolean(), pathCost: z.number().optional() }),
  command: z.strictObject({ distanceToHQ_m: z.number().nonnegative(), linkQuality: z.number().min(0).max(1), overridesParent: z.boolean() }),
  orders: z.array(z.string()),
  flags: z.strictObject({ inContact: z.boolean(), encircled: z.boolean(), broken: z.boolean(), reorganizingUntil: z.number().optional() }),
});
export type UnitState = z.infer<typeof UnitState>;

export const FrontRange = z.strictObject({ min: z.number().positive(), opt: z.number().positive(), max: z.number().positive() })
  .refine((r) => r.min <= r.opt && r.opt <= r.max, "il faut min ≤ opt ≤ max");
export type FrontRange = z.infer<typeof FrontRange>;

export const LevelDef = z.strictObject({
  level: z.number().int().min(0),
  name: z.string(),
  /** Front en km par arme ; la clé "default" est obligatoire. Absent pour les échelons non manœuvrés (armée, corps). */
  frontage_km: z.record(z.string(), FrontRange).superRefine((r, ctx) => {
    if (!("default" in r)) ctx.addIssue({ code: "custom", message: "frontage_km : clé « default » obligatoire" });
    for (const k of Object.keys(r)) {
      if (k !== "default" && !Branch.safeParse(k).success) ctx.addIssue({ code: "custom", path: [k], message: `arme inconnue : ${k}` });
    }
  }).optional(),
  postureFrontageMod: z.partialRecord(Posture, z.number().positive()).optional(),
  /** Rayon de commandement du QG de cet échelon. */
  commandRadius_km: z.number().positive(),
  orderDelayBase_min: z.number().nonnegative(),
  prov: Provenance,
});
export type LevelDef = z.infer<typeof LevelDef>;

/**
 * Inventaire constaté d'une formation à une date (ex. LSSAH, soir du 11/07, Kursk Data Base) : il est réparti entre les
 * bataillons subordonnés au prorata de leur organigramme théorique (sim/scenario/buildInitialState.ts).
 */
export const Inventory = z.strictObject({
  unit: UnitId,
  asOf: z.string(),
  /** Matériel opérationnel. */
  equipment: z.record(EquipmentId, z.number().int().nonnegative()),
  /** Matériel en réparation à la même date (remise en ligne possible, mécanique optionnelle du jalon 8). */
  inRepair: z.record(EquipmentId, z.number().int().nonnegative()).optional(),
  /**
   * Catégories de matériel pour lesquelles l'inventaire est complet : un type de ces catégories qui n'y figure pas vaut 0
   * (l'organigramme ne le complète pas).
   */
  exhaustive: z.array(z.string()).optional(),
  prov: Provenance,
});
export type Inventory = z.infer<typeof Inventory>;

/** Effectif constaté (rare) : remplace l'effectif théorique réduit par l'usure. */
export const PersonnelRecord = z.strictObject({ unit: UnitId, present: z.number().int().nonnegative(), prov: Provenance });

/** Fichier oob.<camp>.json : définitions, inventoires constatés, et surcharges éventuelles de l'état initial. */
export const OobFile = z.strictObject({
  $schema: z.string().optional(),
  side: SideId,
  defs: z.array(UnitDef),
  inventories: z.array(Inventory).default([]),
  personnel: z.array(PersonnelRecord).default([]),
  initial: z.array(UnitState),
});
export type OobFile = z.infer<typeof OobFile>;
