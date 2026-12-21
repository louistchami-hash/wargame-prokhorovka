/**
 * Bac à sable du jalon 3 (CONCEPTION §5, note sur les jalons 3 et 4) : état des éléments, tâches en cours et avance du
 * temps par pas d'une minute. Le jalon 4 branchera ce même code sur le tour simultané (WEGO).
 * Ordres : déplacer, défendre une zone, attaquer le long d'un axe, mettre en réserve (C §7 révisé le 2026-12-16).
 * Pur et déterministe : chaque fonction renvoie un nouvel état, itérations triées par identifiant.
 */
import type { Echelons, Order, Posture, UnitState, Vec2 } from "../../schema";
import { bearingDeg, dist } from "../core/geom";
import { updateCommandLinks } from "../systems/command";
import { cellOf, type CostGrid } from "../systems/costGrid";
import type { SimContext } from "./context";
import { DEFAULT_ECHELONS, planAttack, planDefend, planLine, planMove, speedFactor, type Task } from "./plan";

/** Positions minute par minute pendant le dernier pas (animation continue des pions). */
export type Trails = Record<string, Vec2[]>;

export interface SandboxState {
  /** Trajectoires du dernier pas (éléments qui ont bougé). */
  trails?: Trails;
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
  | { kind: "line"; target: string; targets: string[]; line: Vec2[] }
  | { kind: "defend"; target: string; zone: Vec2[]; crossBarriers?: boolean; echelons?: Echelons }
  | { kind: "attack"; target: string; axis: Vec2[]; echelons?: Echelons }
  | { kind: "reserve"; target: string }
  /** Halte : les éléments s'arrêtent sur place et tiennent (jalon 4). */
  | { kind: "halt"; target: string };

/** Parts des échelons du camp (doctrine du scénario, design), sinon valeurs par défaut. */
export function sideEchelons(ctx: SimContext, side: string, kind: "defend" | "attack"): Echelons {
  return ctx.doctrine?.[side]?.[kind] ?? DEFAULT_ECHELONS;
}

/** Tâches d'un ordre (aperçu ou exécution). */
export function planOrder(ctx: SimContext, st: SandboxState, req: OrderRequest, orderId: string): Map<string, Task> {
  const side = ctx.defsById.get(req.target)!.side;
  switch (req.kind) {
    case "move": return planMove(ctx, st.units, req.target, req.dest, orderId);
    case "defend": return planDefend(ctx, st.units, req.target, req.zone, orderId, req.echelons ?? sideEchelons(ctx, side, "defend"), req.crossBarriers).tasks;
    case "attack": return planAttack(ctx, st.units, req.target, req.axis, orderId, req.echelons ?? sideEchelons(ctx, side, "attack")).tasks;
    case "line": return planLine(ctx, st.units, req.targets, req.line, orderId);
    case "reserve": case "halt": return new Map();
  }
}

/** Aperçu des tâches d'un ordre, sans l'appliquer. */
export function previewOrder(ctx: SimContext, st: SandboxState, req: OrderRequest): Map<string, Task> {
  return planOrder(ctx, st, req, "apercu");
}

/**
 * Donne un ordre : ses tâches remplacent celles des éléments concernés (un ordre plus récent remplace le précédent ;
 * un ordre direct à un bataillon remplace sa part de l'ordre de sa division, décision Q11).
 */
export function issueOrder(ctx: SimContext, st: SandboxState, req: OrderRequest): SandboxState {
  const orderId = `o${st.nextOrder}`;
  const def = ctx.defsById.get(req.target)!;
  const base = { id: orderId, side: def.side, target: req.target, issuedAt: st.minute };
  const units = { ...st.units };
  const next: Record<string, Task> = { ...st.tasks };
  let order: Order;
  let tasks = new Map<string, Task>();
  if (req.kind === "move") {
    order = { ...base, kind: "move", dest: req.dest, route: "fastest" };
    tasks = planOrder(ctx, st, req, orderId);
  } else if (req.kind === "defend") {
    const ech = req.echelons ?? sideEchelons(ctx, def.side, "defend");
    const plan = planDefend(ctx, st.units, req.target, req.zone, orderId, ech, req.crossBarriers);
    order = { ...base, kind: "defend", zone: plan.footprint[0] ?? req.zone, echelons: ech, assignments: Object.fromEntries(plan.assignments), facing: plan.facing, bands: plan.bands, ...(req.crossBarriers ? { crossBarriers: true } : {}) };
    tasks = plan.tasks;
  } else if (req.kind === "line") {
    // Outil de placement : un mouvement pour chaque élément ; le tracé n'est pas gardé comme ordre affiché.
    order = { ...base, kind: "move", dest: req.line[Math.floor(req.line.length / 2)]!, route: "fastest" };
    tasks = planOrder(ctx, st, req, orderId);
  } else if (req.kind === "attack") {
    order = { ...base, kind: "attack", axis: req.axis, intensity: "normal", echelons: req.echelons ?? sideEchelons(ctx, def.side, "attack") };
    tasks = planOrder(ctx, st, req, orderId);
  } else if (req.kind === "halt") {
    order = { ...base, kind: "posture", posture: "holdFirm", localCounterattack: false };
    for (const id of ctx.views.get(req.target)?.leaves ?? []) { delete next[id]; if (units[id]) { const u = { ...units[id]!, orders: [orderId] }; delete u.path; units[id] = u; } }
  } else {
    // Mise en réserve : les éléments s'arrêtent, quittent leur zone et passent en réserve.
    order = { ...base, kind: "posture", posture: "reserve", localCounterattack: true };
    for (const id of ctx.views.get(req.target)?.leaves ?? []) {
      if (!units[id]) continue;
      delete next[id];
      const u: UnitState = { ...units[id]!, posture: "reserve" as Posture, orders: [orderId] };
      delete u.zone;
      delete u.path;
      units[id] = u;
    }
  }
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

function arrive(s: UnitState, t: Task): UnitState {
  const out: UnitState = { ...s, posture: t.posture, facing: t.facing };
  if (t.zone && t.zone.ring.length >= 3) out.zone = { ring: t.zone.ring.map((p) => ({ x: p.x, y: p.y })), facing: t.facing, width_km: t.zone.width_km, depth_km: t.zone.depth_km, area_km2: t.zone.area_km2 };
  else delete out.zone;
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
  const trails: Trails = {};
  for (const id of ids) trails[id] = [{ ...units[id]!.pos! }];
  for (let m = 0; m < minutes; m++) {
    for (const id of ids) {
      const t = tasks[id];
      if (!t) { trails[id]!.push({ ...units[id]!.pos! }); continue; }
      let s = units[id]!;
      if (t.wait_min && t.wait_min > 0) {
        tasks[id] = { ...t, wait_min: t.wait_min - 1 };
        trails[id]!.push({ ...s.pos! });
        continue;
      }
      let pos = { ...s.pos! };
      const path = t.path.map((p) => ({ ...p }));
      // Vitesse selon l'état, la nuit et le contact (design).
      const factor = speedFactor(ctx, units, id, st.minute + m);
      let budget = factor; // minute « à pleine vitesse »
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
        s = arrive({ ...s, pos }, t);
        delete tasks[id];
      } else {
        s = { ...s, pos, facing: heading, posture: "march", path };
        delete s.zone;
        tasks[id] = { ...t, path };
      }
      units[id] = s;
      trails[id]!.push({ ...pos });
    }
  }
  updateCommandLinks(units, ctx.defsById, ctx.scenario.scale.levels);
  return { ...st, minute: st.minute + minutes, units, tasks, trails };
}
