/** Catalogue de matériel (CONCEPTION_V1 §3.2). Tout est du matériel, infanterie comprise. */
import { z } from "zod";
import { EquipmentId, MobilityClass, Provenance, SideId, SourcedNumber, SourcedNumbers } from "./common";

export const EquipmentCategory = z.enum([
  "tank", "commandTank", "observationTank", "assaultGun", "tankDestroyer",
  "spArtillery", "towedArtillery", "rocketArtillery", "towedAT", "aaGun",
  "infantrySquad", "mgTeam", "mortar", "halftrack", "armoredCar", "truck",
]);
export type EquipmentCategory = z.infer<typeof EquipmentCategory>;

/** Classe de cible : ce que voit le tireur. */
export const TargetClass = z.enum(["heavyArmor", "mediumArmor", "lightArmor", "softVehicle", "gun", "infantry"]);
export type TargetClass = z.infer<typeof TargetClass>;

export const RangeBands = z.strictObject({
  /** Bornes des tranches de distance en mètres, croissantes, ex. [0,500,1000,1500,2000,3000]. */
  edges_m: z.array(z.number().nonnegative()).min(2),
  prov: Provenance,
});

export const EquipmentType = z.strictObject({
  id: EquipmentId,
  name: z.string().min(1),
  shortName: z.string().min(1),
  nation: SideId,
  category: EquipmentCategory,
  targetClass: TargetClass,
  /** Équipage ; pour un groupe d'infanterie, son effectif. */
  crew: z.number().int().nonnegative(),
  armor: z.strictObject({
    front_mm: SourcedNumber, side_mm: SourcedNumber, rear_mm: SourcedNumber.optional(), top_mm: SourcedNumber.optional(),
  }).optional(),
  antiArmor: z.strictObject({ penetration_mm: SourcedNumbers, hit: SourcedNumbers, rof_perMin: SourcedNumber }).optional(),
  antiPersonnel: SourcedNumbers.optional(),
  indirect: z.strictObject({
    caliber_mm: z.number().positive(), maxRange_m: SourcedNumber, hePower: SourcedNumber, rof_perMin: SourcedNumber,
  }).optional(),
  mobility: z.strictObject({
    class: MobilityClass,
    road_kmh: SourcedNumber,
    offroad_kmh: SourcedNumber,
    bridgeClass_t: SourcedNumber.optional(),
  }),
  /** Probabilité de panne par heure de marche. */
  reliability: SourcedNumber,
  fuel_per100km: SourcedNumber.optional(),
  ammoLoad: SourcedNumber.optional(),
  silhouette: SourcedNumber,
  detectionRange_m: SourcedNumber.optional(),
  prov: Provenance,
});
export type EquipmentType = z.infer<typeof EquipmentType>;

export const EquipmentCatalog = z.strictObject({
  $schema: z.string().optional(),
  rangeBands: RangeBands,
  types: z.array(EquipmentType),
}).superRefine((c, ctx) => {
  const edges = c.rangeBands.edges_m;
  for (let i = 1; i < edges.length; i++) {
    if (!(edges[i]! > edges[i - 1]!)) ctx.addIssue({ code: "custom", path: ["rangeBands", "edges_m", i], message: "bornes strictement croissantes" });
  }
  const nBands = edges.length - 1;
  const seen = new Set<string>();
  c.types.forEach((t, i) => {
    if (seen.has(t.id)) ctx.addIssue({ code: "custom", path: ["types", i, "id"], message: `matériel en double : ${t.id}` });
    seen.add(t.id);
    const arrays: [string, number[] | undefined][] = [
      ["antiArmor.penetration_mm", t.antiArmor?.penetration_mm.value],
      ["antiArmor.hit", t.antiArmor?.hit.value],
      ["antiPersonnel", t.antiPersonnel?.value],
    ];
    for (const [name, arr] of arrays) {
      if (arr && arr.length !== nBands) {
        ctx.addIssue({ code: "custom", path: ["types", i, ...name.split(".")], message: `${name} : ${nBands} valeurs attendues (une par tranche de distance), ${arr.length} trouvées` });
      }
    }
  });
});
export type EquipmentCatalog = z.infer<typeof EquipmentCatalog>;
