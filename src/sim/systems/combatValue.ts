/**
 * Valeur de combat calculée à partir du matériel et de l'état de l'unité (C §8 : jamais saisie à la main).
 * Quatre catégories (C §9.3) : blindés, antichars, infanterie, artillerie. Les coefficients sont des paramètres de
 * jeu (design) à calibrer au jalon 5 ; la formule complète du combat (distance, cible, terrain) viendra alors.
 */
import type { EquipmentType, EquipStock } from "../../schema";

export interface CombatValue { armor: number; antitank: number; infantry: number; artillery: number; total: number }

/** Coefficients de pondération des catégories (design). */
export const CV_WEIGHTS = { armor: 1.0, antitank: 0.8, infantry: 0.12, artillery: 0.5 };
const ARMOR_CATS = new Set(["tank", "commandTank", "assaultGun", "tankDestroyer"]);

/** Puissance antichar d'un matériel : coup au but × pénétration, dans la tranche 500–1000 m (indice 1). */
export function antiTankPower(e: EquipmentType): number {
  const aa = e.antiArmor;
  if (!aa) return 0;
  const pen = aa.penetration_mm.value[1] ?? 0;
  const hit = aa.hit.value[1] ?? 0;
  return (hit * pen) / 50;
}

/** Résistance relative d'un blindé (protection frontale). */
export function protection(e: EquipmentType): number {
  return 0.6 + (e.armor?.front_mm.value ?? 0) / 100;
}

export function equipmentValue(equipment: Readonly<Record<string, EquipStock>>, catalog: ReadonlyMap<string, EquipmentType>): CombatValue {
  const v = { armor: 0, antitank: 0, infantry: 0, artillery: 0 };
  for (const id of Object.keys(equipment).sort()) {
    const n = equipment[id]!.operational;
    const e = catalog.get(id);
    if (!e || n === 0) continue;
    const at = antiTankPower(e);
    if (ARMOR_CATS.has(e.category)) v.armor += n * (at + 0.3) * protection(e);
    else if (at > 0 && (e.category === "towedAT" || e.category === "aaGun")) v.antitank += n * at;
    if (e.category === "infantrySquad" || e.category === "mgTeam") v.infantry += n * (e.antiPersonnel?.value[0] ?? 0);
    if (e.indirect) v.artillery += (n * e.indirect.hePower.value * Math.min(e.indirect.rof_perMin.value, 10)) / 5;
  }
  const total = v.armor * CV_WEIGHTS.armor + v.antitank * CV_WEIGHTS.antitank + v.infantry * CV_WEIGHTS.infantry + v.artillery * CV_WEIGHTS.artillery;
  return { ...v, total };
}

/** Modificateur d'état : moral × cohésion × (1 − fatigue/2) × munitions (C §9.3, simplifié). */
export function conditionFactor(s: { morale: number; cohesion: number; fatigue: number; supply: { ammo: number } }): number {
  return (s.morale / 100) * (s.cohesion / 100) * (1 - s.fatigue / 200) * Math.min(1, s.supply.ammo / 50);
}
