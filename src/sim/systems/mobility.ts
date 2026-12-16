/**
 * Classe de mobilité d'un élément (CONCEPTION §4) : il marche au pas de ses engins principaux.
 * - Blindés (chars, canons d'assaut, chasseurs de chars, automoteurs) : classe la plus représentée parmi eux, la plus lente
 *   en cas d'égalité.
 * - Sinon, unité motorisée : semi-chenillés s'ils sont plus nombreux que les camions, sinon roues.
 * - Sinon, artillerie tractée non motorisée : « towed » (traction hippomobile) ; sinon à pied.
 * Règle de design, pure et déterministe.
 */
import type { EquipmentType, MobilityClass, UnitDef, UnitState } from "../../schema";

const ARMORED = new Set(["tank", "commandTank", "observationTank", "assaultGun", "tankDestroyer", "spArtillery"]);
/** Du plus lent au plus rapide (égalités). */
const SLOW_FIRST: MobilityClass[] = ["towed", "foot", "tracked_heavy", "tracked_medium", "halftrack", "tracked_light", "wheeled"];

export function unitMobility(def: Pick<UnitDef, "motorized">, state: Pick<UnitState, "equipment">, catalog: ReadonlyMap<string, EquipmentType>): MobilityClass {
  const armored = new Map<MobilityClass, number>();
  let trucks = 0;
  let halftracks = 0;
  let towedGuns = 0;
  for (const id of Object.keys(state.equipment).sort()) {
    const n = state.equipment[id]!.operational;
    const t = catalog.get(id);
    if (!t || n === 0) continue;
    if (ARMORED.has(t.category)) armored.set(t.mobility.class, (armored.get(t.mobility.class) ?? 0) + n);
    else if (t.category === "truck") trucks += n;
    else if (t.category === "halftrack") halftracks += n;
    else if (t.category === "towedArtillery" || t.category === "rocketArtillery") towedGuns += n;
  }
  if (armored.size > 0) {
    let best: MobilityClass = "tracked_medium";
    let bn = -1;
    for (const c of SLOW_FIRST) {
      const k = armored.get(c) ?? 0;
      if (k > bn) { bn = k; best = c; }
    }
    return best;
  }
  if (def.motorized) return halftracks > trucks ? "halftrack" : "wheeled";
  if (towedGuns > 0) return "towed";
  return "foot";
}
