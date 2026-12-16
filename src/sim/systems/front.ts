/**
 * Front élastique (partie C §6) : chaque élément de combat tient un segment de front, une largeur réelle en km, orienté
 * vers l'ennemi. Densité = valeur de combat (× état) / largeur tenue.
 * Largeurs : `scale.levels[*].frontage_km` (min, optimale, max par arme) × modificateur de posture (design).
 * Pur et déterministe.
 */
import type { EquipmentType, LevelDef, Posture, UnitDef, UnitState, Vec2 } from "../../schema";
import { bearingDeg, dist, headingVec, perpLeft, type Polyline } from "../core/geom";
import { conditionFactor, equipmentValue } from "./combatValue";

/** Armes qui tiennent un front (les QG, l'artillerie, l'antiaérien et les transmissions n'en tiennent pas). */
export const FRONT_BRANCHES = new Set<UnitDef["branch"]>([
  "panzer", "panzergrenadier", "tank", "heavyTank", "motorRifle", "mechanized", "rifle", "infantry", "airborne",
  "antitank", "assaultGun", "recon", "engineer", "motorcycle",
]);

export const holdsFront = (def: Pick<UnitDef, "branch" | "isHQ">): boolean => !def.isHQ && FRONT_BRANCHES.has(def.branch);

/** Postures sans front tenu : une unité en réserve ou en marche ne tient pas de ligne. */
export const NO_FRONT_POSTURES = new Set<Posture>(["reserve", "march"]);

export interface FrontRange { min: number; opt: number; max: number }

/** Largeurs (m) que peut tenir un élément selon son arme, son niveau et sa posture. */
export function frontageRange(def: Pick<UnitDef, "branch" | "level">, posture: Posture, levels: readonly LevelDef[]): FrontRange {
  const lv = levels[Math.min(def.level, levels.length - 1)]!;
  const fr = lv.frontage_km?.[def.branch] ?? lv.frontage_km?.["default"] ?? { min: 0.3, opt: 1, max: 2.5 };
  const mod = lv.postureFrontageMod?.[posture] ?? 1;
  return { min: fr.min * 1000, opt: fr.opt * 1000 * mod, max: fr.max * 1000 };
}

/** Segment de front droit de largeur w centré en p, perpendiculaire au cap (degrés, 0 = nord). De gauche à droite. */
export function straightFront(p: Vec2, facingDeg: number, w: number): Polyline {
  const f = headingVec(facingDeg);
  const left = perpLeft(f);
  return [{ x: p.x + left.x * w / 2, y: p.y + left.y * w / 2 }, { x: p.x - left.x * w / 2, y: p.y - left.y * w / 2 }];
}

/** Valeur de combat effective (matériel × état). */
export function effectiveValue(s: UnitState, catalog: ReadonlyMap<string, EquipmentType>): number {
  return equipmentValue(s.equipment, catalog).total * conditionFactor(s);
}

/** Densité du front : valeur de combat effective par km tenu (0 sans front). */
export function frontDensity(s: UnitState, catalog: ReadonlyMap<string, EquipmentType>): number {
  if (!s.front || s.front.width_km <= 0) return 0;
  return effectiveValue(s, catalog) / s.front.width_km;
}

/**
 * Fronts de départ : chaque élément de combat fait face à l'élément ennemi le plus proche, sur sa largeur optimale
 * (selon sa posture). Les éléments en réserve et les autres éléments n'ont qu'un cap.
 */
export function deployInitialFronts(states: Record<string, UnitState>, defsById: ReadonlyMap<string, UnitDef>, levels: readonly LevelDef[]): void {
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
    if (holdsFront(d) && !NO_FRONT_POSTURES.has(s.posture)) {
      const w = frontageRange(d, s.posture, levels).opt;
      s.front = { line: straightFront(s.pos, s.facing, w), width_km: w / 1000 };
    }
  }
}
