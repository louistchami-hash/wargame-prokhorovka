/**
 * Construction de l'état initial des éléments manœuvrables (CONCEPTION §2, principes 1 à 4).
 * - Matériel : chaque inventaire constaté d'une formation est réparti entre ses éléments manœuvrables au prorata de
 *   leur organigramme théorique (plus forts restes, égalités départagées par identifiant). Le matériel qu'aucun
 *   inventaire ne couvre vient de l'organigramme, réduit par l'usure de la division (décision Q9).
 * - Effectifs : organigramme × (1 − usure).
 * - Positions : position placée à la main, sinon autour du QG de la formation parente (règle de design).
 * Pure et déterministe : itérations triées par identifiant, trigonométrie de dmath.
 */
import type { EquipStock, Inventory, Posture, ScenarioFile, ToeTemplate, UnitDef, UnitState, Vec2 } from "../../schema";
import { dcos, dsin, TWO_PI } from "../core/dmath";

export interface Placement { unit: string; pos: Vec2; posture?: Posture | undefined }

export interface InitialInput {
  scenario: Pick<ScenarioFile, "sides" | "scale">;
  defs: readonly UnitDef[];
  inventories: readonly Inventory[];
  toe: readonly ToeTemplate[];
  placements: readonly Placement[];
  /** Catégorie de chaque matériel (catalogue), pour les inventaires complets par catégorie. */
  categoryOf: (equipmentId: string) => string | undefined;
}

export interface InitialResult {
  states: Record<string, UnitState>;
  /** Remarques de construction (matériel sans destinataire théorique, position par défaut…). */
  notes: string[];
}

const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Répartit n unités entières selon des poids, par la méthode des plus forts restes (déterministe). */
export function largestRemainder(n: number, weights: readonly { id: string; w: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  const total = weights.reduce((s, x) => s + x.w, 0);
  if (n <= 0 || total <= 0 || weights.length === 0) {
    for (const x of weights) out.set(x.id, 0);
    return out;
  }
  const parts = weights.map((x) => {
    const exact = (n * x.w) / total;
    const base = Math.floor(exact);
    return { id: x.id, base, rem: exact - base };
  });
  let left = n - parts.reduce((s, p) => s + p.base, 0);
  const order = [...parts].sort((a, b) => (b.rem - a.rem) || byId(a.id, b.id));
  for (const p of order) {
    if (left <= 0) break;
    p.base += 1;
    left -= 1;
  }
  for (const p of parts) out.set(p.id, p.base);
  return out;
}

export function buildInitialState(input: InitialInput): InitialResult {
  const notes: string[] = [];
  const defs = [...input.defs].sort((a, b) => byId(a.id, b.id));
  const def = new Map(defs.map((d) => [d.id, d] as const));
  const children = new Map<string, string[]>();
  for (const d of defs) if (d.originalParentId) children.set(d.originalParentId, [...(children.get(d.originalParentId) ?? []), d.id]);
  const toe = new Map(input.toe.map((t) => [t.id, t] as const));
  const maneuver = input.scenario.scale.maneuverLevel;
  const isLeaf = (id: string): boolean => (def.get(id)!.level >= maneuver) && !children.has(id);
  const leavesUnder = (id: string): string[] => {
    if (!def.has(id)) return [];
    if (isLeaf(id)) return [id];
    return (children.get(id) ?? []).flatMap(leavesUnder).sort(byId);
  };
  const divisionOf = (id: string): string | null => {
    let d = def.get(id);
    while (d && d.level > 2 && d.originalParentId) d = def.get(d.originalParentId);
    return d && d.level === 2 ? d.id : null;
  };
  const sideCfg = (id: string) => input.scenario.sides[def.get(id)!.side];
  const attrition = (id: string): number => {
    const cfg = sideCfg(id);
    const div = divisionOf(id);
    const byDiv = div ? cfg.attritionByDivision?.[div]?.value : undefined;
    return byDiv ?? cfg.attritionDefault?.value ?? 0;
  };
  const condition = (id: string) => {
    const cfg = sideCfg(id);
    const div = divisionOf(id);
    return (div && cfg.conditionByDivision?.[div]) || cfg.conditionDefault || { morale: 70, fatigue: 20, experience: 50, cohesion: 70 };
  };

  const leaves = defs.filter((d) => isLeaf(d.id)).map((d) => d.id);
  const equip = new Map<string, Record<string, EquipStock>>(leaves.map((id) => [id, {}]));
  const covered = new Set<string>(); // « élément|matériel » fixé par un inventaire
  const stock = (id: string, e: string): EquipStock => {
    const rec = equip.get(id)!;
    return (rec[e] ??= { operational: 0, damaged: 0, inRepair: 0, destroyed: 0 });
  };

  // 1. Inventaires constatés
  const invs = [...input.inventories].sort((a, b) => byId(a.unit, b.unit));
  for (const inv of invs) {
    const targets = leavesUnder(inv.unit);
    if (targets.length === 0) { notes.push(`inventaire de ${inv.unit} : aucun élément manœuvrable`); continue; }
    const distribute = (e: string, n: number, field: "operational" | "inRepair"): void => {
      let weights = targets.map((id) => ({ id, w: toe.get(def.get(id)!.toeRef ?? "")?.equipment[e] ?? 0 }));
      if (weights.every((x) => x.w === 0)) {
        // Aucun organigramme ne prévoit ce matériel : il va au QG de la formation, sinon au premier élément.
        const hq = targets.find((id) => def.get(id)!.hqOf === inv.unit) ?? targets[0]!;
        weights = targets.map((id) => ({ id, w: id === hq ? 1 : 0 }));
        if (n > 0) notes.push(`${inv.unit} : « ${e} » sans organigramme correspondant, attribué à ${hq}`);
      }
      for (const [id, k] of largestRemainder(n, weights)) {
        if (field === "operational") covered.add(`${id}|${e}`);
        if (k > 0) stock(id, e)[field] += k;
      }
    };
    for (const e of Object.keys(inv.equipment).sort(byId)) distribute(e, inv.equipment[e]!, "operational");
    // Inventaire complet pour certaines catégories : les types non listés valent 0 dans toute la formation.
    if (inv.exhaustive?.length) {
      const cats = new Set(inv.exhaustive);
      for (const id of targets) {
        for (const e of Object.keys(toe.get(def.get(id)!.toeRef ?? "")?.equipment ?? {})) {
          const c = input.categoryOf(e);
          if (c && cats.has(c)) covered.add(`${id}|${e}`);
        }
      }
    }
    for (const e of Object.keys(inv.inRepair ?? {}).sort(byId)) distribute(e, inv.inRepair![e]!, "inRepair");
  }

  // 2. Organigrammes (matériel non couvert), effectifs, état
  const placements = new Map(input.placements.map((p) => [p.unit, p] as const));
  const states: Record<string, UnitState> = {};
  for (const id of leaves) {
    const d = def.get(id)!;
    const t = toe.get(d.toeRef ?? "");
    if (!t) notes.push(`${id} : pas d'organigramme`);
    const a = attrition(id);
    for (const [e, n] of Object.entries(t?.equipment ?? {}).sort(([x], [y]) => byId(x, y))) {
      if (covered.has(`${id}|${e}`)) continue;
      const k = Math.floor(n * (1 - a) + 0.5);
      if (k > 0) stock(id, e).operational += k;
    }
    const c = condition(id);
    const rec = equip.get(id)!;
    const equipment: Record<string, EquipStock> = {};
    for (const e of Object.keys(rec).sort(byId)) equipment[e] = rec[e]!;
    states[id] = {
      id,
      parentId: d.originalParentId,
      posture: placements.get(id)?.posture ?? (d.side === "SU" && (d.branch === "tank" || d.branch === "heavyTank" || d.branch === "mechanized") ? "reserve" : "defend"),
      equipment,
      personnel: { present: Math.floor((t?.personnel ?? 0) * (1 - a) + 0.5), killed: 0, wounded: 0, missing: 0 },
      morale: c.morale, fatigue: c.fatigue, experience: c.experience, cohesion: c.cohesion,
      disorganization: 0,
      entrenchment: 0,
      supply: { ammo: 100, fuel: 100, inSupply: true },
      command: { distanceToHQ_m: 0, linkQuality: 1, overridesParent: false },
      orders: [],
      flags: { inContact: false, encircled: false, broken: false },
    };
  }

  // 3. Positions : placées à la main, sinon autour de la position du QG de la formation parente (ou d'un ancêtre).
  const hqOf = new Map<string, string>();
  for (const d of defs) if (d.isHQ && d.hqOf) hqOf.set(d.hqOf, d.id);
  const anchorOf = (formation: string | null): Vec2 | null => {
    let f = formation;
    while (f) {
      const hq = hqOf.get(f);
      const p = (hq && placements.get(hq)) || placements.get(f);
      if (p) return p.pos;
      f = def.get(f)?.originalParentId ?? null;
    }
    return null;
  };
  const unplacedBySibling = new Map<string, string[]>();
  for (const id of leaves) {
    const p = placements.get(id);
    if (p) { states[id]!.pos = { x: p.pos.x, y: p.pos.y }; continue; }
    const parent = def.get(id)!.originalParentId ?? "";
    unplacedBySibling.set(parent, [...(unplacedBySibling.get(parent) ?? []), id]);
  }
  for (const [parent, ids] of [...unplacedBySibling.entries()].sort(([a], [b]) => byId(a, b))) {
    const anchor = anchorOf(parent || null);
    ids.forEach((id, k) => {
      if (!anchor) { notes.push(`${id} : aucune position (ni placement ni QG ancêtre placé)`); states[id]!.pos = { x: 0, y: 0 }; return; }
      const ang = (TWO_PI * (k + 0.5)) / ids.length;
      const r = 450 + 150 * (k % 2); // design : éléments disposés en couronne autour du QG
      states[id]!.pos = { x: anchor.x + r * dcos(ang), y: anchor.y + r * dsin(ang) };
      notes.push(`${id} : position par défaut autour de ${parent}`);
    });
  }
  return { states, notes };
}
