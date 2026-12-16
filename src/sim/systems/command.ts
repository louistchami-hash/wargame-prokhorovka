/**
 * Liens de commandement (partie C §5.3) : chaque élément est relié au QG de sa formation. Plus il s'en éloigne au-delà du
 * rayon de commandement du QG, plus le lien se dégrade (qualité 1 → 0). Les malus viendront au jalon 6.
 * Pur et déterministe.
 */
import type { LevelDef, UnitDef, UnitState } from "../../schema";
import { dist } from "../core/geom";

/** Le lien est parfait jusqu'au rayon, nul à `LINK_ZERO_AT` × rayon (design). */
export const LINK_ZERO_AT = 2;

export function linkQuality(distance_m: number, radius_m: number): number {
  if (distance_m <= radius_m) return 1;
  const q = 1 - (distance_m - radius_m) / ((LINK_ZERO_AT - 1) * radius_m);
  return q < 0 ? 0 : q;
}

/** Index des éléments de QG par formation commandée. */
export function hqIndex(defs: Iterable<UnitDef>): Map<string, string> {
  const m = new Map<string, string>();
  for (const d of defs) if (d.isHQ && d.hqOf) m.set(d.hqOf, d.id);
  return m;
}

/**
 * QG dont dépend un élément : celui de sa formation, ou pour un élément de QG celui de la formation supérieure ; à défaut,
 * le premier ancêtre qui a un QG placé. Renvoie aussi le niveau de la formation commandée (pour le rayon).
 */
export function commandingHQ(
  id: string, defsById: ReadonlyMap<string, UnitDef>, hqOf: ReadonlyMap<string, string>, states: Readonly<Record<string, UnitState>>,
): { hq: string; level: number } | null {
  const d = defsById.get(id);
  if (!d) return null;
  let f = d.originalParentId;
  if (d.isHQ && d.hqOf) f = defsById.get(d.hqOf)?.originalParentId ?? null;
  while (f) {
    const hq = hqOf.get(f);
    if (hq && hq !== id && states[hq]?.pos) return { hq, level: defsById.get(f)!.level };
    f = defsById.get(f)?.originalParentId ?? null;
  }
  return null;
}

/** Met à jour distance au QG et qualité du lien de chaque élément. */
export function updateCommandLinks(states: Record<string, UnitState>, defsById: ReadonlyMap<string, UnitDef>, levels: readonly LevelDef[]): void {
  const hqOf = hqIndex(defsById.values());
  for (const id of Object.keys(states).sort()) {
    const s = states[id]!;
    const c = commandingHQ(id, defsById, hqOf, states);
    if (!c || !s.pos) { s.command = { ...s.command, distanceToHQ_m: 0, linkQuality: 1 }; continue; }
    const r = (levels[Math.min(c.level, levels.length - 1)]?.commandRadius_km ?? 5) * 1000;
    const dm = dist(s.pos, states[c.hq]!.pos!);
    s.command = { ...s.command, distanceToHQ_m: dm, linkQuality: linkQuality(dm, r) };
  }
}
