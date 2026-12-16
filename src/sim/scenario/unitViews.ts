/**
 * Vues de la hiérarchie pour l'affichage et les panneaux (principe 1 de la conception : une formation est un agrégat).
 * - Position d'une formation : celle de son élément de QG s'il existe, sinon le barycentre de ses subordonnés.
 * - Agrégats : matériel et effectifs sommés, état moyen pondéré par les effectifs.
 * - Coupe d'affichage : quelles unités montrer pour un niveau de zoom et des formations ouvertes (zoom sémantique).
 * Pur et déterministe.
 */
import type { EquipStock, UnitDef, UnitState, Vec2 } from "../../schema";

export interface UnitView {
  def: UnitDef;
  pos: Vec2;
  children: string[];
  /** Éléments manœuvrables de la formation (elle-même si c'est un élément). */
  leaves: string[];
  /** Ancêtres, de la racine au parent. */
  ancestors: string[];
  isLeaf: boolean;
}

const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function buildUnitViews(defs: readonly UnitDef[], states: Readonly<Record<string, UnitState>>): Map<string, UnitView> {
  const def = new Map(defs.map((d) => [d.id, d] as const));
  const children = new Map<string, string[]>();
  for (const d of [...defs].sort((a, b) => byId(a.id, b.id))) {
    if (d.originalParentId && def.has(d.originalParentId)) children.set(d.originalParentId, [...(children.get(d.originalParentId) ?? []), d.id]);
  }
  const hqOf = new Map<string, string>();
  for (const d of defs) if (d.isHQ && d.hqOf) hqOf.set(d.hqOf, d.id);
  const views = new Map<string, UnitView>();
  const build = (id: string): UnitView | null => {
    const known = views.get(id);
    if (known) return known;
    const d = def.get(id)!;
    const kids = children.get(id) ?? [];
    const kidViews = kids.map(build).filter((v): v is UnitView => v !== null);
    const leaves = kids.length === 0 ? (states[id] ? [id] : []) : kidViews.flatMap((v) => v.leaves);
    if (leaves.length === 0) return null; // formation absente (aucun élément sur la carte)
    let pos: Vec2;
    const hq = hqOf.get(id);
    if (kids.length === 0) pos = states[id]!.pos ?? { x: 0, y: 0 };
    else if (hq && states[hq]?.pos) pos = states[hq]!.pos!;
    else {
      let x = 0;
      let y = 0;
      for (const v of kidViews) { x += v.pos.x; y += v.pos.y; }
      pos = { x: x / kidViews.length, y: y / kidViews.length };
    }
    const ancestors: string[] = [];
    let p = d.originalParentId;
    while (p && def.has(p)) { ancestors.unshift(p); p = def.get(p)!.originalParentId; }
    const v: UnitView = { def: d, pos, children: kidViews.map((k) => k.def.id), leaves: [...leaves].sort(byId), ancestors, isLeaf: kids.length === 0 };
    views.set(id, v);
    return v;
  };
  for (const d of [...defs].sort((a, b) => byId(a.id, b.id))) build(d.id);
  return views;
}

export interface Aggregate {
  equipment: Record<string, EquipStock>;
  personnel: UnitState["personnel"];
  morale: number; fatigue: number; experience: number; cohesion: number;
  ammo: number; fuel: number;
}

export function aggregate(view: UnitView, states: Readonly<Record<string, UnitState>>): Aggregate {
  const eq: Record<string, EquipStock> = {};
  const pers = { present: 0, killed: 0, wounded: 0, missing: 0 };
  const w = { morale: 0, fatigue: 0, experience: 0, cohesion: 0, ammo: 0, fuel: 0 };
  let weight = 0;
  for (const id of view.leaves) {
    const s = states[id];
    if (!s) continue;
    for (const [e, st] of Object.entries(s.equipment)) {
      const t = (eq[e] ??= { operational: 0, damaged: 0, inRepair: 0, destroyed: 0 });
      t.operational += st.operational; t.damaged += st.damaged; t.inRepair += st.inRepair; t.destroyed += st.destroyed;
    }
    pers.present += s.personnel.present; pers.killed += s.personnel.killed; pers.wounded += s.personnel.wounded; pers.missing += s.personnel.missing;
    const k = Math.max(1, s.personnel.present);
    weight += k;
    w.morale += s.morale * k; w.fatigue += s.fatigue * k; w.experience += s.experience * k; w.cohesion += s.cohesion * k;
    w.ammo += s.supply.ammo * k; w.fuel += s.supply.fuel * k;
  }
  const avg = (x: number): number => (weight > 0 ? x / weight : 0);
  return { equipment: eq, personnel: pers, morale: avg(w.morale), fatigue: avg(w.fatigue), experience: avg(w.experience), cohesion: avg(w.cohesion), ammo: avg(w.ammo), fuel: avg(w.fuel) };
}

/**
 * Coupe d'affichage pour un niveau L : on descend depuis les racines ; une unité est montrée si son niveau est ≥ L
 * ou si c'est un élément manœuvrable ; une formation ouverte (double-clic) est toujours dépliée d'un cran.
 */
export function visibleUnits(views: ReadonlyMap<string, UnitView>, level: number, opened: ReadonlySet<string> = new Set()): string[] {
  const out: string[] = [];
  const walk = (id: string): void => {
    const v = views.get(id)!;
    if (v.isLeaf || (v.def.level >= level && !opened.has(id))) { out.push(id); return; }
    for (const c of v.children) walk(c);
  };
  const roots = [...views.values()].filter((v) => v.ancestors.length === 0).map((v) => v.def.id).sort(byId);
  for (const r of roots) walk(r);
  return out;
}

/** Ancêtre visible le plus proche (pour animer l'éclatement et le regroupement). */
export function nearestVisible(views: ReadonlyMap<string, UnitView>, id: string, visible: ReadonlySet<string>): string | null {
  const v = views.get(id);
  if (!v) return null;
  for (let i = v.ancestors.length - 1; i >= 0; i--) if (visible.has(v.ancestors[i]!)) return v.ancestors[i]!;
  return null;
}
