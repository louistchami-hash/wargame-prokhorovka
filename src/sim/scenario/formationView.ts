/**
 * Vue des formations pour l'affichage (principe 1 de CONCEPTION : une formation est un agrégat,
 * son pion est une vue). Position d'une formation = position de son QG si elle est placée,
 * sinon barycentre des positions de ses subordonnés placés. Fonction pure et déterministe.
 */
import type { Provenance, UnitDef } from "../../schema";
import type { Vec2 } from "../core/geom/vec";

export interface Placement { unit: string; pos: Vec2; prov: Provenance }

export interface FormationView {
  def: UnitDef;
  pos: Vec2;
  /** Provenance de la position : celle du QG, ou « C » si la position est un barycentre. */
  posProv: Provenance;
  /** Chaîne hiérarchique, de la racine à l'unité (identifiants). */
  path: string[];
  /** Vrai si l'unité n'a pas de parent dans l'ordre de bataille. */
  isRoot: boolean;
}

export function buildFormationViews(defs: readonly UnitDef[], placements: readonly Placement[]): FormationView[] {
  const byId = new Map(defs.map((d) => [d.id, d] as const));
  const children = new Map<string, string[]>();
  for (const d of [...defs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    if (d.originalParentId) {
      const list = children.get(d.originalParentId) ?? [];
      list.push(d.id);
      children.set(d.originalParentId, list);
    }
  }
  const placed = new Map(placements.map((p) => [p.unit, p] as const));
  const memo = new Map<string, { pos: Vec2; prov: Provenance } | null>();

  const positionOf = (id: string): { pos: Vec2; prov: Provenance } | null => {
    if (memo.has(id)) return memo.get(id)!;
    const own = placed.get(id);
    let res: { pos: Vec2; prov: Provenance } | null = null;
    if (own) res = { pos: own.pos, prov: own.prov };
    else {
      const pts = (children.get(id) ?? []).map(positionOf).filter((p): p is { pos: Vec2; prov: Provenance } => p !== null);
      if (pts.length > 0) {
        let x = 0;
        let y = 0;
        for (const p of pts) { x += p.pos.x; y += p.pos.y; }
        res = { pos: { x: x / pts.length, y: y / pts.length }, prov: { confidence: "C", note: "Barycentre des positions des formations subordonnées (pas de QG placé)." } };
      }
    }
    memo.set(id, res);
    return res;
  };

  const pathOf = (d: UnitDef): string[] => {
    const out = [d.id];
    let p = d.originalParentId;
    while (p && byId.has(p)) { out.unshift(p); p = byId.get(p)!.originalParentId; }
    return out;
  };

  const out: FormationView[] = [];
  for (const d of [...defs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const p = positionOf(d.id);
    if (!p) continue;
    out.push({ def: d, pos: p.pos, posProv: p.prov, path: pathOf(d), isRoot: d.originalParentId === null });
  }
  return out;
}
