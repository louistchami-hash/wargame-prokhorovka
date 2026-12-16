/**
 * Bac à sable du jalon 3 (CONCEPTION §5, note sur les jalons 3 et 4) : état des éléments, tâches en cours et avance du
 * temps par pas d'une minute. Le jalon 4 branchera ce même code sur le tour simultané (WEGO).
 * Pur et déterministe : chaque fonction renvoie un nouvel état, itérations triées par identifiant.
 */
import type { Order, Posture, UnitState, Vec2 } from "../../schema";
import { bearingDeg, dist, polylineLength } from "../core/geom";
import { updateCommandLinks } from "../systems/command";
import { cellOf, type CostGrid } from "../systems/costGrid";
import { frontageRange, holdsFront, NO_FRONT_POSTURES, straightFront } from "../systems/front";
import type { SimContext } from "./context";
import { DEFAULT_RESERVE_FRACTION, planHold, planMove, type Task } from "./plan";

export interface SandboxState {
  /** Minutes depuis le début de la partie (05:00, heure de Moscou). */
  minute: number;
  units: Record<string, UnitState>;
  tasks: Record<string, Task>;
  /** Ordres donnés (formation ou élément), du plus ancien au plus récent. */
  orders: Order[];
  nextOrder: number;
}

export function createSandbox(ctx: SimContext, units: Readonly<Record<string, UnitState>>): SandboxState {
  const u = structuredClone(units) as Record<string, UnitState>;
  updateCommandLinks(u, ctx.defsById, ctx.scenario.scale.levels);
  return { minute: 0, units: u, tasks: {}, orders: [], nextOrder: 1 };
}

export type OrderRequest =
  | { kind: "move"; target: string; dest: Vec2 }
  | { kind: "hold"; target: string; line: Vec2[]; reserveFraction?: number };

/** Aperçu des tâches d'un ordre, sans l'appliquer. */
export function previewOrder(ctx: SimContext, st: SandboxState, req: OrderRequest): Map<string, Task> {
  const id = `apercu`;
  return req.kind === "move"
    ? planMove(ctx, st.units, req.target, req.dest, id)
    : planHold(ctx, st.units, req.target, req.line, id, req.reserveFraction ?? DEFAULT_RESERVE_FRACTION).tasks;
}

/**
 * Donne un ordre : ses tâches remplacent celles des éléments concernés (un ordre plus récent remplace le précédent ;
 * un ordre direct à un bataillon remplace sa part de l'ordre de sa division, décision Q11).
 */
export function issueOrder(ctx: SimContext, st: SandboxState, req: OrderRequest): SandboxState {
  const orderId = `o${st.nextOrder}`;
  const def = ctx.defsById.get(req.target)!;
  const base = { id: orderId, side: def.side, target: req.target, issuedAt: st.minute };
  let order: Order;
  let tasks: Map<string, Task>;
  if (req.kind === "move") {
    order = { ...base, kind: "move", dest: req.dest, route: "fastest" };
    tasks = planMove(ctx, st.units, req.target, req.dest, orderId);
  } else {
    const plan = planHold(ctx, st.units, req.target, req.line, orderId, req.reserveFraction ?? DEFAULT_RESERVE_FRACTION);
    order = { ...base, kind: "hold", line: req.line, reserveFraction: req.reserveFraction ?? DEFAULT_RESERVE_FRACTION, assignments: Object.fromEntries(plan.assignments) };
    tasks = plan.tasks;
  }
  const next: Record<string, Task> = { ...st.tasks };
  const units = { ...st.units };
  for (const [id, t] of [...tasks.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    next[id] = t;
    // « Ordre propre » : l'élément a reçu un ordre direct (décision Q11).
    units[id] = { ...units[id]!, orders: [orderId], command: { ...units[id]!.command, overridesParent: req.target === id } };
  }
  return { ...st, tasks: next, units, orders: [...st.orders, order], nextOrder: st.nextOrder + 1 };
}

/** Annule les tâches en cours des éléments donnés. */
export function cancelTasks(st: SandboxState, ids: readonly string[]): SandboxState {
  const tasks = { ...st.tasks };
  for (const id of ids) delete tasks[id];
  return { ...st, tasks };
}

/** Vitesse (m/min) à une position, selon la grille de coût de la classe de mobilité de l'élément. */
function speedAt(g: CostGrid, fallback_kmh: number, p: Vec2): number {
  const minutes = g.minutes[cellOf(g, p)]!;
  if (Number.isFinite(minutes) && minutes > 0) return g.cell / minutes;
  return (fallback_kmh * 1000) / 60;
}

function arrive(ctx: SimContext, id: string, s: UnitState, t: Task): UnitState {
  const d = ctx.defsById.get(id)!;
  const posture: Posture = t.posture;
  const out: UnitState = { ...s, posture, facing: t.facing };
  if (t.line && t.line.length >= 2) {
    out.front = { line: t.line.map((p) => ({ x: p.x, y: p.y })), width_km: polylineLength(t.line) / 1000 };
  } else if (holdsFront(d) && !NO_FRONT_POSTURES.has(posture)) {
    const w = frontageRange(d, posture, ctx.scenario.scale.levels).opt;
    out.front = { line: straightFront(s.pos!, t.facing, w), width_km: w / 1000 };
  } else delete out.front;
  delete out.path;
  return out;
}

/** Avance le temps de `minutes` minutes (pas d'une minute). */
export function stepSandbox(ctx: SimContext, st: SandboxState, minutes: number): SandboxState {
  const units: Record<string, UnitState> = { ...st.units };
  const tasks: Record<string, Task> = { ...st.tasks };
  const ids = Object.keys(tasks).sort();
  // Classe de mobilité figée pendant le pas (le matériel ne change pas sans combat).
  const mob = new Map(ids.map((id) => {
    const m = ctx.mobilityOf(id, units[id]!);
    return [id, { g: ctx.grid(m), fallback: ctx.scenario.scale.marchRate_kmh.rates[m]?.offroad ?? 3 }] as const;
  }));
  for (let m = 0; m < minutes; m++) {
    for (const id of ids) {
      const t = tasks[id];
      if (!t) continue;
      let s = units[id]!;
      let pos = { ...s.pos! };
      const path = t.path.map((p) => ({ ...p }));
      let budget = 1; // minute
      let heading = s.facing ?? 0;
      while (budget > 1e-9 && path.length > 0) {
        const target = path[0]!;
        const d = dist(pos, target);
        if (d < 1e-6) { path.shift(); continue; }
        const v = speedAt(mob.get(id)!.g, mob.get(id)!.fallback, pos);
        // On avance au plus d'une demi-cellule à la fois : la vitesse suit le terrain traversé.
        const stepLen = Math.min(d, ctx.scenario.scale.gridCell_m / 2);
        const need = stepLen / v;
        heading = bearingDeg(pos, target);
        if (need <= budget) {
          const k = stepLen / d;
          pos = { x: pos.x + (target.x - pos.x) * k, y: pos.y + (target.y - pos.y) * k };
          budget -= need;
          if (stepLen === d) path.shift();
        } else {
          const k = (stepLen * (budget / need)) / d;
          pos = { x: pos.x + (target.x - pos.x) * k, y: pos.y + (target.y - pos.y) * k };
          budget = 0;
        }
      }
      if (path.length === 0) {
        s = arrive(ctx, id, { ...s, pos }, t);
        delete tasks[id];
      } else {
        s = { ...s, pos, facing: heading, posture: "march", path };
        delete s.front;
        tasks[id] = { ...t, path };
      }
      units[id] = s;
    }
  }
  updateCommandLinks(units, ctx.defsById, ctx.scenario.scale.levels);
  return { ...st, minute: st.minute + minutes, units, tasks };
}
