/**
 * Bac à sable du jalon 3 (CONCEPTION §5, note sur les jalons 3 et 4) : état des éléments, tâches en cours et avance du
 * temps par pas d'une minute. Le jalon 4 branchera ce même code sur le tour simultané (WEGO).
 * Ordres : déplacer, défendre une zone, attaquer le long d'un axe, mettre en réserve (C §7 révisé le 2026-12-16).
 * Pur et déterministe : chaque fonction renvoie un nouvel état, itérations triées par identifiant.
 */
import type { Echelons, GameEvent, Order, Posture, UnitState, Vec2 } from "../../schema";
import { bearingDeg, dist } from "../core/geom";
import { updateCommandLinks } from "../systems/command";
import { cellOf, type CostGrid } from "../systems/costGrid";
import type { SimContext } from "./context";
import { STRAGGLER_M } from "./formation";
import { approachInColumn, COHESION_TOL_M, DEFAULT_ECHELONS, planAttack, planDefend, planLine, planMove, speedFactor, type Task } from "./plan";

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

/**
 * Demande d'ordre. `loose` : sans cohésion (chacun à sa vitesse) ; `veto` : décisions d'initiative refusées (annulation
 * d'une décision depuis le journal).
 */
export type OrderRequest = ({
  kind: "move"; target: string; dest: Vec2 }
  | { kind: "line"; target: string; targets: string[]; line: Vec2[] }
  | { kind: "defend"; target: string; zone: Vec2[]; crossBarriers?: boolean; echelons?: Echelons }
  | { kind: "attack"; target: string; axis: Vec2[]; echelons?: Echelons }
  | { kind: "reserve"; target: string }
  /** Halte : les éléments s'arrêtent sur place et tiennent (jalon 4). */
  | { kind: "halt"; target: string }
  /** Initiative des subordonnés d'une formation, ou d'un camp entier (`side:DE`) : réglage sans délai. */
  | { kind: "initiative"; target: string; level: InitiativeLevel; radius_m?: number }) & { loose?: boolean; veto?: string[] };

/** Initiative des unités (demande du 2026-12-21) : aucune (exécution stricte), limitée, large. */
export type InitiativeLevel = "none" | "limited" | "broad";

/** Parts des échelons du camp (doctrine du scénario, design), sinon valeurs par défaut. */
export function sideEchelons(ctx: SimContext, side: string, kind: "defend" | "attack"): Echelons {
  return ctx.doctrine?.[side]?.[kind] ?? DEFAULT_ECHELONS;
}

/** Tâches d'un ordre (aperçu ou exécution). */
export function planOrder(ctx: SimContext, st: SandboxState, req: OrderRequest, orderId: string): Map<string, Task> {
  const side = ctx.defsById.get(req.target)!.side;
  switch (req.kind) {
    case "move": return withVeto(planMove(ctx, st.units, req.target, req.dest, orderId, req.loose), req.veto);
    case "defend": {
      const plan = planDefend(ctx, st.units, req.target, req.zone, orderId, req.echelons ?? sideEchelons(ctx, side, "defend"), req.crossBarriers);
      return approachInColumn(ctx, st.units, req.target, plan.tasks, plan.footprint[0] ?? req.zone, orderId, req.loose);
    }
    case "attack": return planAttack(ctx, st.units, req.target, req.axis, orderId, req.echelons ?? sideEchelons(ctx, side, "attack"), req.loose).tasks;
    case "line": return planLine(ctx, st.units, req.targets, req.line, orderId);
    case "reserve": case "halt": case "initiative": return new Map();
  }
}

function withVeto(tasks: Map<string, Task>, veto?: string[]): Map<string, Task> {
  if (!veto?.length) return tasks;
  for (const [id, t] of tasks) tasks.set(id, { ...t, veto });
  return tasks;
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

/** Distance d'arrêt devant l'ennemi (m, design) : un élément n'avance jamais plus près ; le combat viendra au jalon 5. */
export const STOP_RANGE_M = 500;

/** Options du pas de mouvement (tour simultané) : initiative des éléments et journal des décisions. */
export interface StepOptions {
  initiative(id: string): InitiativeLevel;
  /** Décisions d'initiative et blocages (ajoutés au journal). */
  events: GameEvent[];
}

/** Directions de recherche d'une place (12 directions, sans trigonométrie : cosinus et sinus exacts tabulés). */
const DIRS: readonly Vec2[] = [
  { x: 1, y: 0 }, { x: 0.8660254037844387, y: 0.5 }, { x: 0.5, y: 0.8660254037844387 }, { x: 0, y: 1 },
  { x: -0.5, y: 0.8660254037844387 }, { x: -0.8660254037844387, y: 0.5 }, { x: -1, y: 0 }, { x: -0.8660254037844387, y: -0.5 },
  { x: -0.5, y: -0.8660254037844387 }, { x: 0, y: -1 }, { x: 0.5, y: -0.8660254037844387 }, { x: 0.8660254037844387, y: -0.5 },
];

/** Rayon d'empilement (m, design) : deux éléments amis plus proches sont « empilés ». */
export const STACK_M = 220;

function nearest(pts: readonly Vec2[], p: Vec2): { d: number; q: Vec2 | null } {
  let d = Infinity;
  let q: Vec2 | null = null;
  for (const o of pts) { const dd = dist(o, p); if (dd < d) { d = dd; q = o; } }
  return { d, q };
}

/** Avance le temps de `minutes` minutes (pas d'une minute). */
export function stepSandbox(ctx: SimContext, st: SandboxState, minutes: number, opts?: StepOptions): SandboxState {
  const units: Record<string, UnitState> = { ...st.units };
  const tasks: Record<string, Task> = { ...st.tasks };
  const ids0 = Object.keys(tasks).sort();
  const mob = new Map<string, { g: CostGrid; fallback: number }>();
  const mobOf = (id: string): { g: CostGrid; fallback: number } => {
    let m = mob.get(id);
    if (!m) {
      const c = ctx.mobilityOf(id, units[id]!);
      m = { g: ctx.grid(c), fallback: ctx.scenario.scale.marchRate_kmh.rates[c]?.offroad ?? 3 };
      mob.set(id, m);
    }
    return m;
  };
  const sideOf = (id: string): string => ctx.defsById.get(id)?.side ?? "";
  const name = (id: string): string => ctx.defsById.get(id)?.shortName ?? id;
  const trails: Trails = {};
  for (const id of ids0) trails[id] = [{ ...units[id]!.pos! }];
  const all = Object.keys(units).sort();
  for (let m = 0; m < minutes; m++) {
    const minute = st.minute + m;
    // Positions par camp au début de la minute (ennemis à ne pas traverser, amis à ne pas empiler).
    const bySide = new Map<string, { id: string; p: Vec2 }[]>();
    for (const id of all) { const p = units[id]!.pos; if (p) { const k = sideOf(id); if (!bySide.has(k)) bySide.set(k, []); bySide.get(k)!.push({ id, p }); } }
    const enemiesOf = (id: string): Vec2[] => [...bySide.entries()].filter(([k]) => k !== sideOf(id)).flatMap(([, l]) => l.map((x) => x.p));
    const friendsOf = (id: string): Vec2[] => (bySide.get(sideOf(id)) ?? []).filter((x) => x.id !== id).map((x) => units[x.id]!.pos!);
    // Cohésion : progression (place comprise) du plus en retard du gros de chaque formation ; un retardataire de plus de
    // STRAGGLER_M derrière la médiane rattrape sans être attendu.
    const prog = new Map<string, number[]>();
    for (const id of Object.keys(tasks).sort()) {
      const t = tasks[id]!;
      if (!t.form) continue;
      const k = ((t.walked ?? 0) - t.form.base) - t.form.v;
      if (!prog.has(t.form.key)) prog.set(t.form.key, []);
      prog.get(t.form.key)!.push(k);
    }
    const slowest = new Map<string, number>();
    for (const [key, ks] of prog) {
      const sorted = [...ks].sort((x, y) => x - y);
      const median = sorted[Math.floor(sorted.length / 2)]!;
      slowest.set(key, sorted.find((k) => k >= median - STRAGGLER_M)!);
    }
    for (const id of Object.keys(tasks).sort()) {
      const t = tasks[id];
      if (!t) continue;
      if (!trails[id]) trails[id] = Array.from({ length: m + 1 }, () => ({ ...units[id]!.pos! }));
      let s = units[id]!;
      if (t.wait_min && t.wait_min > 0) {
        tasks[id] = { ...t, wait_min: t.wait_min - 1 };
        trails[id]!.push({ ...s.pos! });
        continue;
      }
      // Les plus rapides attendent les plus lents (sauf ordre contraire : pas de `form`).
      const sl = t.form ? slowest.get(t.form.key) : undefined;
      if (t.form && sl !== undefined && ((t.walked ?? 0) - t.form.base) - t.form.v > sl + COHESION_TOL_M) {
        trails[id]!.push({ ...s.pos! });
        continue;
      }
      let pos = { ...s.pos! };
      const path = t.path.map((p) => ({ ...p }));
      const factor = speedFactor(ctx, units, id, minute);
      let budget = factor;
      let heading = s.facing ?? 0;
      let walked = t.walked ?? 0;
      const enemies = enemiesOf(id);
      let blocked: { d: number; q: Vec2 } | null = null;
      const { g, fallback } = mobOf(id);
      while (budget > 1e-9 && path.length > 0) {
        const target = path[0]!;
        const d = dist(pos, target);
        if (d < 1e-6) { path.shift(); continue; }
        const v = speedAt(g, fallback, pos);
        const stepLen = Math.min(d, ctx.scenario.scale.gridCell_m / 2);
        const need = stepLen / v;
        const k = need <= budget ? stepLen / d : (stepLen * (budget / need)) / d;
        const next = { x: pos.x + (target.x - pos.x) * k, y: pos.y + (target.y - pos.y) * k };
        // Jamais à travers l'ennemi : pas de pas qui rapproche à moins de la distance d'arrêt.
        const e1 = nearest(enemies, next);
        if (e1.q && e1.d < STOP_RANGE_M && e1.d < nearest(enemies, pos).d) { blocked = { d: e1.d, q: e1.q }; break; }
        heading = bearingDeg(pos, target);
        walked += dist(pos, next);
        pos = next;
        if (need <= budget) { budget -= need; if (stepLen === d) path.shift(); } else budget = 0;
      }
      const level = opts?.initiative(id) ?? "none";
      if (blocked && opts) {
        if (level !== "none" && !t.veto?.includes("deploy")) {
          // Initiative : s'arrêter et se déployer face à l'ennemi (en se décalant si un ami est déjà là).
          s = { ...s, pos, posture: "defend", facing: bearingDeg(pos, blocked.q) };
          delete s.path;
          delete s.zone;
          delete tasks[id];
          units[id] = s;
          trails[id]!.push({ ...pos });
          opts.events.push({ minute: minute + 1, side: sideOf(id) as "DE" | "SU", kind: "initiative", units: [id], pos, text: `${name(id)} s'arrête et se déploie : contact ennemi à ${Math.round(blocked.d)} m.`, data: { decision: "deploy", unit: id, orderId: t.orderId, dest: t.dest } });
          const nd = arrivalDecision(ctx, id, s, { ...t, veto: [...(t.veto ?? []), "cover"] }, friendsOf(id), enemies);
          if (nd) {
            const nt = moveTaskTo(ctx, units, id, nd.to, { ...t, posture: "defend", facing: s.facing ?? 0 });
            if (nt) { tasks[id] = nt; opts.events.push({ minute: minute + 1, side: sideOf(id) as "DE" | "SU", kind: "initiative", units: [id], pos, text: `${name(id)} ${nd.text}`, data: { decision: nd.decision, unit: id, orderId: t.orderId, dest: { ...pos } } }); }
          }
          continue;
        }
        if (!t.blockedNoted) opts.events.push({ minute: minute + 1, side: sideOf(id) as "DE" | "SU", kind: "blocked", units: [id], pos, text: `${name(id)} bloqué par l'ennemi à ${Math.round(blocked.d)} m (exécution stricte : il attend).` });
      }
      if (path.length === 0) {
        s = arrive({ ...s, pos }, t);
        delete tasks[id];
        // Initiative à l'arrivée : éviter l'empilement, puis se mettre à couvert à proximité.
        const nudge = opts && level !== "none" && !t.noInit ? arrivalDecision(ctx, id, s, t, friendsOf(id), enemies) : null;
        if (nudge) {
          const nt = moveTaskTo(ctx, units, id, nudge.to, t);
          if (nt) {
            tasks[id] = nt;
            opts!.events.push({ minute: minute + 1, side: sideOf(id) as "DE" | "SU", kind: "initiative", units: [id], pos, text: `${name(id)} ${nudge.text}`, data: { decision: nudge.decision, unit: id, orderId: t.orderId, dest: { ...pos } } });
          }
        }
      } else {
        s = { ...s, pos, facing: heading, posture: "march", path };
        delete s.zone;
        tasks[id] = { ...t, path, walked, ...(blocked && !t.blockedNoted ? { blockedNoted: true } : {}) };
      }
      units[id] = s;
      trails[id]!.push({ ...pos });
    }
    for (const id of Object.keys(trails)) while (trails[id]!.length < m + 2) trails[id]!.push({ ...units[id]!.pos! });
  }
  updateCommandLinks(units, ctx.defsById, ctx.scenario.scale.levels);
  return { ...st, minute: st.minute + minutes, units, tasks, trails };
}

/** Petite tâche de déplacement issue d'une décision d'initiative (même ordre, même posture et zone). */
function moveTaskTo(ctx: SimContext, units: Readonly<Record<string, UnitState>>, id: string, to: Vec2, t: Task): Task | null {
  const s = units[id];
  if (!s?.pos) return null;
  const g = ctx.grid(ctx.mobilityOf(id, s));
  if (!Number.isFinite(g.minutes[cellOf(g, to)]!)) return null;
  return { ...t, dest: to, path: [to], walked: 0, noInit: true, eta_min: 5 };
}

/**
 * Décision d'initiative à l'arrivée (niveau limité ou large) : si un ami est à moins de `STACK_M`, se décaler vers la place
 * libre la plus proche ; sinon, en terrain découvert, gagner un couvert (bois, village, ravin) à moins de 300 m.
 */
function arrivalDecision(ctx: SimContext, id: string, s: UnitState, t: Task, friends: readonly Vec2[], enemies: readonly Vec2[]): { to: Vec2; text: string; decision: string } | null {
  const p = s.pos!;
  const g = ctx.grid(ctx.mobilityOf(id, s));
  const free = (q: Vec2): boolean => Number.isFinite(g.minutes[cellOf(g, q)]!) && nearest(friends, q).d >= STACK_M + 30 && nearest(enemies, q).d >= STOP_RANGE_M;
  if (!t.veto?.includes("unstack") && nearest(friends, p).d < STACK_M) {
    for (const r of [280, 420, 560, 700]) for (const d of DIRS) {
      const q = { x: p.x + d.x * r, y: p.y + d.y * r };
      if (free(q)) return { to: q, decision: "unstack", text: `se décale de ${r} m pour ne pas s'empiler.` };
    }
  }
  if (!t.veto?.includes("cover") && ctx.concealment(p) < 0.4 && (s.posture === "defend" || s.posture === "reserve" || s.posture === "holdFirm")) {
    let best: { q: Vec2; c: number; r: number } | null = null;
    for (const r of [100, 200, 300]) for (const d of DIRS) {
      const q = { x: p.x + d.x * r, y: p.y + d.y * r };
      const c = ctx.concealment(q);
      if (c >= 0.5 && free(q) && (!best || c > best.c + 1e-9)) best = { q, c, r };
    }
    if (best) return { to: best.q, decision: "cover", text: `se met à couvert à ${best.r} m.` };
  }
  return null;
}
