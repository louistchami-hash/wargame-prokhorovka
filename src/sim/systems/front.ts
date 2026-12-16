/**
 * Zones de responsabilité (partie C §6 révisée le 2026-12-16) : un élément de combat qui défend tient une ZONE, avec une
 * largeur face à l'ennemi et une profondeur ; densité = valeur de combat (× état) / surface.
 * Largeurs possibles : `scale.levels[*].frontage_km` (min, optimale, max par arme) × modificateur de posture (design).
 * Pur et déterministe.
 */
import type { EquipmentType, LevelDef, Posture, UnitDef, UnitState, Vec2 } from "../../schema";
import { bearingDeg, dist } from "../core/geom";
import { conditionFactor, equipmentValue } from "./combatValue";

/** Armes qui tiennent une zone (les QG, l'artillerie, l'antiaérien et les transmissions n'en tiennent pas). */
export const FRONT_BRANCHES = new Set<UnitDef["branch"]>([
  "panzer", "panzergrenadier", "tank", "heavyTank", "motorRifle", "mechanized", "rifle", "infantry", "airborne",
  "antitank", "assaultGun", "recon", "engineer", "motorcycle",
]);

export const holdsFront = (def: Pick<UnitDef, "branch" | "isHQ">): boolean => !def.isHQ && FRONT_BRANCHES.has(def.branch);

/** Postures sans zone tenue : une unité en réserve ou en marche ne défend pas de zone. */
export const NO_FRONT_POSTURES = new Set<Posture>(["reserve", "march"]);

export interface FrontRange { min: number; opt: number; max: number }

/** Largeurs (m) que peut tenir un élément selon son arme, son niveau et sa posture. */
export function frontageRange(def: Pick<UnitDef, "branch" | "level">, posture: Posture, levels: readonly LevelDef[]): FrontRange {
  const lv = levels[Math.min(def.level, levels.length - 1)]!;
  const fr = lv.frontage_km?.[def.branch] ?? lv.frontage_km?.["default"] ?? { min: 0.3, opt: 1, max: 2.5 };
  const mod = lv.postureFrontageMod?.[posture] ?? 1;
  return { min: fr.min * 1000, opt: fr.opt * 1000 * mod, max: fr.max * 1000 };
}

/** Valeur de combat effective (matériel × état). */
export function effectiveValue(s: UnitState, catalog: ReadonlyMap<string, EquipmentType>): number {
  return equipmentValue(s.equipment, catalog).total * conditionFactor(s);
}

/** Densité d'une zone tenue : valeur de combat effective par km² (0 sans zone). */
export function zoneDensity(s: UnitState, catalog: ReadonlyMap<string, EquipmentType>): number {
  if (!s.zone || s.zone.area_km2 <= 0) return 0;
  return effectiveValue(s, catalog) / s.zone.area_km2;
}

/** Caps de départ : chaque élément fait face à l'élément ennemi le plus proche. Aucune zone tant qu'aucun ordre n'en donne. */
export function initialFacing(states: Record<string, UnitState>, defsById: ReadonlyMap<string, UnitDef>): void {
  const ids = Object.keys(states).sort();
  const bySide = new Map<string, { id: string; pos: Vec2 }[]>();
  for (const id of ids) {
    const s = states[id]!;
    if (!s.pos) continue;
    const side = defsById.get(id)!.side;
    bySide.set(side, [...(bySide.get(side) ?? []), { id, pos: s.pos }]);
  }
  for (const id of ids) {
    const s = states[id]!;
    const d = defsById.get(id)!;
    if (!s.pos) continue;
    let best: Vec2 | null = null;
    let bd = Infinity;
    for (const [side, list] of [...bySide.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (side === d.side) continue;
      for (const e of list) {
        const k = dist(s.pos, e.pos);
        if (k < bd) { bd = k; best = e.pos; }
      }
    }
    s.facing = best ? bearingDeg(s.pos, best) : 0;
  }
}
