/**
 * Tour simultané (WEGO, C §3 et CONCEPTION §1.3, jalon 4). Les deux camps donnent leurs ordres ; le moteur résout l'heure
 * en sous-pas de 10 minutes (6 par tour, paramétrable) : commandement (transmission, conditions, abandon) → mouvement
 * minute par minute → contact. Le combat arrive au jalon 5, la détection au jalon 7.
 *
 * Délai d'un ordre (design, `scale.levels[].orderDelayBase_min`) : base du niveau visé × éloignement du QG × qualité du
 * chef × désorganisation, arrondi au sous-pas supérieur. Un ordre est replanifié à son entrée en vigueur, à partir des
 * positions du moment. Un ordre plus récent l'emporte sur un plus ancien pour les éléments qu'il concerne (décision Q11).
 *
 * Pur et déterministe : itérations triées par identifiant, aucune horloge ni hasard non semé. La graine est gardée pour
 * les systèmes aléatoires des jalons suivants (flux dérivés par tour, sous-pas et système).
 */
import type { Condition, GameEvent, Order, OrderRuntime, SideId, UnitState, Vec2 } from "../../schema";
import { dist } from "../core/geom";
import { stateHash } from "../core/hash";
import { updateCommandLinks } from "../systems/command";
import type { SimContext } from "./context";
import { planDefend, planMove, type Task } from "./plan";
import { approachInColumn } from "./plan";
import { createSandbox, planOrder, sideEchelons, stepSandbox, type InitiativeLevel, type OrderRequest, type SandboxState, type Trails } from "./sandbox";

/** Abandon d'un ordre : condition, puis halte sur place ou repli vers les positions de départ. */
export interface AbortRule { when: Condition; then: "halt" | "fallback" }
/** Ordre tel que le joueur (ou l'IA) le donne : demande, camp, départ conditionnel, abandon. */
export interface QueuedOrder { req: OrderRequest; side: SideId; start?: Condition; abort?: AbortRule }

export interface OrderState extends OrderRuntime {
  /** Délai de transmission calculé (minutes, arrondi au sous-pas). */
  delay_min: number;
  /** Effectif présent des éléments visés au moment de l'ordre (condition « pertes »). */
  base: number;
  /** Positions des éléments à l'entrée en vigueur (repli). */
  origin?: Record<string, Vec2>;
}

export interface GameRun extends SandboxState {
  seed: number;
  /** Tour en cours (0 = 05:00–06:00). */
  turn: number;
  runtime: Record<string, OrderState>;
  queued: Record<string, QueuedOrder>;
  /** Tâches prévues au moment de l'ordre (affichées pendant la transmission). */
  preview: Record<string, Record<string, Task>>;
  /** Paires de formations (division contre division) au contact, triées. */
  contacts: string[];
  log: GameEvent[];
  over: boolean;
  /** Initiative réglée par formation (identifiant) ou par camp (`side:DE`) ; à défaut, la doctrine du camp. */
  initiative: Record<string, InitiativeLevel>;
}

/** Relecture d'un tour, pour un camp (sans brouillard avant le jalon 7 : tout est visible). */
export interface TurnReplay {
  side: SideId;
  from: number;
  to: number;
  /** Positions minute par minute des éléments qui ont bougé (minutes from..to, bornes comprises). */
  trails: Trails;
  events: GameEvent[];
}

export interface TurnResult { state: GameRun; replays: Partial<Record<SideId, TurnReplay>>; hash: string }

const KIND_LABEL: Record<OrderRequest["kind"], string> = {
  move: "déplacement", line: "ligne de front", defend: "défense", attack: "attaque", reserve: "mise en réserve", halt: "halte", initiative: "initiative",
};

export const orderIndex = (id: string): number => Number(id.slice(1)) || 0;

export function createGame(ctx: SimContext, units: Readonly<Record<string, UnitState>>, seed: number): GameRun {
  const sb = createSandbox(ctx, units);
  return { ...sb, seed, turn: 0, runtime: {}, queued: {}, preview: {}, contacts: contactPairs(ctx, sb.units).keys, log: [], over: false, initiative: {} };
}

/** Initiative d'un élément : réglage de la formation la plus proche, sinon du camp, sinon la doctrine (design). */
export function initiativeOf(ctx: SimContext, st: Pick<GameRun, "initiative">, id: string): InitiativeLevel {
  const anc = ctx.views.get(id)?.ancestors ?? [];
  for (const a of [id, ...[...anc].reverse()]) { const l = st.initiative[a]; if (l) return l; }
  const side = ctx.defsById.get(id)?.side ?? "";
  return st.initiative[`side:${side}`] ?? ctx.doctrine?.[side]?.initiative ?? "limited";
}

/** Éléments concernés par une demande. */
export function requestLeaves(ctx: SimContext, req: OrderRequest): string[] {
  const ids = req.kind === "line" ? req.targets : [req.target];
  return [...new Set(ids.flatMap((id) => ctx.views.get(id)?.leaves ?? []))].sort();
}

const name = (ctx: SimContext, id: string): string => ctx.defsById.get(id)?.shortName ?? id;

/** Horloge du scénario : nombre de tours, durée du tour, sous-pas (valeurs par défaut de C §3). */
export function clockOf(ctx: SimContext): { turns: number; turnMin: number; substeps: number; subMin: number } {
  const c = ctx.scenario.clock;
  const turnMin = c?.turnDuration_min ?? 60;
  const substeps = c?.substeps ?? 6;
  return { turns: c?.turns ?? 17, turnMin, substeps, subMin: turnMin / substeps };
}

/** Délai de transmission (minutes, arrondi au sous-pas supérieur, au moins un sous-pas). */
export function orderDelay(ctx: SimContext, units: Readonly<Record<string, UnitState>>, req: OrderRequest): number {
  const sc = ctx.scenario.scale;
  const sub = clockOf(ctx).subMin;
  const targets = req.kind === "line" ? req.targets : [req.target];
  let worst = 0;
  for (const t of [...targets].sort()) {
    const def = ctx.defsById.get(t);
    if (!def) continue;
    const base = sc.levels.find((l) => l.level === def.level)?.orderDelayBase_min ?? sub;
    const leaves = ctx.views.get(t)?.leaves ?? [t];
    // Éloignement : lien au QG de la cible (ou moyenne des éléments) ; 1 → ×1, 0 → ×2.
    let q = 0, dis = 0, n = 0;
    for (const l of leaves) { const s = units[l]; if (!s) continue; q += s.command.linkQuality; dis += s.disorganization; n++; }
    const link = n ? q / n : 1;
    const disorg = n ? dis / n : 0;
    // Qualité du chef (0..100, 50 = neutre) ; sans donnée, neutre.
    const skill = def.commander?.skill?.value ?? 50;
    const d = base * (2 - link) * (1.25 - skill / 200) * (1 + disorg / 100);
    worst = Math.max(worst, d);
  }
  return Math.max(sub, Math.ceil(worst / sub - 1e-9) * sub);
}

/** Effectif présent total des éléments. */
function personnel(units: Readonly<Record<string, UnitState>>, leaves: readonly string[]): number {
  let p = 0;
  for (const l of leaves) p += units[l]?.personnel.present ?? 0;
  return p;
}

/** Fiche d'ordre (affichage, sauvegarde) d'une demande. */
function orderRecord(ctx: SimContext, st: SandboxState, q: QueuedOrder, id: string): Order {
  const req = q.req;
  const base = { id, side: q.side, target: req.target, issuedAt: st.minute, ...(q.start ? { start: q.start } : {}) };
  switch (req.kind) {
    case "move": return { ...base, kind: "move", dest: req.dest, route: "fastest" };
    case "line": return { ...base, kind: "move", dest: req.line[Math.floor(req.line.length / 2)]!, route: "fastest" };
    case "attack": return { ...base, kind: "attack", axis: req.axis, intensity: "normal", echelons: req.echelons ?? sideEchelons(ctx, q.side, "attack") };
    case "defend": {
      const ech = req.echelons ?? sideEchelons(ctx, q.side, "defend");
      const plan = planDefend(ctx, st.units, req.target, req.zone, id, ech, req.crossBarriers);
      return { ...base, kind: "defend", zone: plan.footprint[0] ?? req.zone, echelons: ech, assignments: Object.fromEntries(plan.assignments), facing: plan.facing, bands: plan.bands, ...(req.crossBarriers ? { crossBarriers: true } : {}) };
    }
    case "reserve": return { ...base, kind: "posture", posture: "reserve", localCounterattack: true };
    case "halt": case "initiative": return { ...base, kind: "posture", posture: "holdFirm", localCounterattack: false };
  }
}

/** Donne un ordre : il part en transmission (pas d'effet avant son entrée en vigueur). */
export function queueOrder(ctx: SimContext, st: GameRun, q: QueuedOrder): GameRun {
  const id = `o${st.nextOrder}`;
  // Réglage d'initiative : immédiat, sans fiche d'ordre (il garde un numéro pour la correspondance avec les brouillons).
  if (q.req.kind === "initiative") return { ...st, nextOrder: st.nextOrder + 1, initiative: { ...st.initiative, [q.req.target]: q.req.level } };
  const delay = orderDelay(ctx, st.units, q.req);
  const leaves = requestLeaves(ctx, q.req);
  const record = orderRecord(ctx, st, q, id);
  const preview = Object.fromEntries([...planOrder(ctx, st, q.req, id).entries()].sort(([a], [b]) => (a < b ? -1 : 1)));
  return {
    ...st,
    nextOrder: st.nextOrder + 1,
    orders: [...st.orders, record],
    queued: { ...st.queued, [id]: q },
    preview: { ...st.preview, [id]: preview },
    runtime: { ...st.runtime, [id]: { id, status: "inTransmission", effectiveAt: st.minute + delay, delay_min: delay, base: personnel(st.units, leaves) } },
  };
}

/** Évalue une condition au moment présent. */
export function evalCondition(ctx: SimContext, st: GameRun, c: Condition, orderId: string): boolean {
  switch (c.type) {
    case "atTime": return st.minute >= c.minute;
    case "orderComplete": return st.runtime[c.orderId]?.status === "done";
    case "lossesExceed": {
      const rt = st.runtime[orderId];
      const q = st.queued[orderId];
      if (!rt || !q || rt.base <= 0) return false;
      return (1 - personnel(st.units, requestLeaves(ctx, q.req)) / rt.base) * 100 > c.pct;
    }
    case "enemyWithin": {
      const q = st.queued[orderId];
      if (!q) return false;
      const mine = requestLeaves(ctx, q.req).map((l) => st.units[l]?.pos).filter((p): p is Vec2 => !!p);
      for (const id of Object.keys(st.units).sort()) {
        if (ctx.defsById.get(id)?.side === q.side) continue;
        const p = st.units[id]!.pos;
        if (p && mine.some((m) => dist(m, p) <= c.dist_m)) return true;
      }
      return false;
    }
    case "and": return c.of.every((x) => evalCondition(ctx, st, x, orderId));
    case "or": return c.of.some((x) => evalCondition(ctx, st, x, orderId));
  }
}

function event(st: GameRun, e: Omit<GameEvent, "minute">): GameEvent {
  return { minute: st.minute, ...e };
}

/** Entrée en vigueur : replanification aux positions du moment ; les éléments déjà sous un ordre plus récent le gardent. */
function activate(ctx: SimContext, st: GameRun, id: string, events: GameEvent[], afterWait = false): GameRun {
  const q = st.queued[id]!;
  const idx = orderIndex(id);
  const leaves = requestLeaves(ctx, q.req);
  const keep = leaves.filter((l) => st.units[l] && !(orderIndex(st.units[l]!.orders?.[0] ?? "o0") > idx));
  const rt = st.runtime[id]!;
  if (!keep.length) {
    events.push(event(st, { side: q.side, kind: "orderSuperseded", units: [q.req.target], text: `Ordre ${id} (${name(ctx, q.req.target)}) remplacé par un ordre plus récent.` }));
    return { ...st, runtime: { ...st.runtime, [id]: { ...rt, status: "superseded" } } };
  }
  const units = { ...st.units };
  const tasks = { ...st.tasks };
  let orders = st.orders;
  let planned = new Map<string, Task>();
  if (q.req.kind === "defend") {
    const ech = q.req.echelons ?? sideEchelons(ctx, q.side, "defend");
    const plan = planDefend(ctx, st.units, q.req.target, q.req.zone, id, ech, q.req.crossBarriers);
    planned = approachInColumn(ctx, st.units, q.req.target, plan.tasks, plan.footprint[0] ?? q.req.zone, id, q.req.loose);
    orders = orders.map((o) => (o.id === id && o.kind === "defend" ? { ...o, zone: plan.footprint[0] ?? o.zone, assignments: Object.fromEntries(plan.assignments), facing: plan.facing, bands: plan.bands } : o));
  } else if (q.req.kind !== "reserve" && q.req.kind !== "halt") {
    planned = planOrder(ctx, st, q.req, id);
  }
  const origin: Record<string, Vec2> = {};
  for (const l of keep) {
    const u: UnitState = { ...units[l]!, orders: [id], command: { ...units[l]!.command, overridesParent: q.req.target === l } };
    if (u.pos) origin[l] = { ...u.pos };
    delete tasks[l];
    if (q.req.kind === "reserve" || q.req.kind === "halt") {
      if (q.req.kind === "reserve") { u.posture = "reserve"; delete u.zone; }
      delete u.path;
    }
    const t = planned.get(l);
    if (t) tasks[l] = t;
    units[l] = u;
  }
  const instant = q.req.kind === "reserve" || q.req.kind === "halt";
  events.push(event(st, {
    side: q.side, kind: "orderActive", units: [q.req.target],
    pos: st.units[keep[0]!]?.pos,
    text: afterWait
      ? `${name(ctx, q.req.target)} : condition de départ remplie, ${KIND_LABEL[q.req.kind]} en cours (ordre ${id}).`
      : `${name(ctx, q.req.target)} : ordre de ${KIND_LABEL[q.req.kind]} reçu (transmis en ${rt.delay_min} min).`,
  }));
  const status: OrderRuntime["status"] = instant ? "done" : "active";
  return { ...st, units, tasks, orders, runtime: { ...st.runtime, [id]: { ...rt, status, origin } } };
}

/** Abandon : les éléments encore sous cet ordre s'arrêtent, ou reviennent à leur position de départ. */
function abort(ctx: SimContext, st: GameRun, id: string, events: GameEvent[]): GameRun {
  const q = st.queued[id]!;
  const rt = st.runtime[id]!;
  const tasks = { ...st.tasks };
  const mine = Object.keys(st.units).filter((l) => st.units[l]!.orders?.[0] === id).sort();
  for (const l of mine) {
    delete tasks[l];
    const o = rt.origin?.[l];
    if (q.abort?.then === "fallback" && o) {
      const t = planMove(ctx, st.units, l, o, id).get(l);
      if (t) tasks[l] = { ...t, posture: "withdraw" };
    }
  }
  events.push(event(st, {
    side: q.side, kind: "orderAborted", units: [q.req.target], pos: st.units[mine[0] ?? q.req.target]?.pos,
    text: `${name(ctx, q.req.target)} : ordre ${id} abandonné (${q.abort?.then === "fallback" ? "repli vers la position de départ" : "halte sur place"}).`,
  }));
  return { ...st, tasks, runtime: { ...st.runtime, [id]: { ...rt, status: "aborted" } } };
}

/** Commandement au début d'un sous-pas : transmission, attente de condition, abandon. */
function commandPhase(ctx: SimContext, st: GameRun, events: GameEvent[]): GameRun {
  const ids = Object.keys(st.runtime).sort((a, b) => orderIndex(a) - orderIndex(b));
  for (const id of ids) {
    const rt = st.runtime[id]!;
    const q = st.queued[id];
    if (!q) continue;
    if (rt.status === "inTransmission" && st.minute >= rt.effectiveAt) {
      if (q.start && !evalCondition(ctx, st, q.start, id)) {
        st = { ...st, runtime: { ...st.runtime, [id]: { ...rt, status: "waiting" } } };
        events.push(event(st, { side: q.side, kind: "orderWaiting", units: [q.req.target], text: `${name(ctx, q.req.target)} : ordre ${id} reçu, en attente de sa condition de départ.` }));
      } else st = activate(ctx, st, id, events);
    } else if (rt.status === "waiting" && q.start && evalCondition(ctx, st, q.start, id)) {
      st = activate(ctx, st, id, events, true);
    } else if (rt.status === "active" && q.abort && evalCondition(ctx, st, q.abort.when, id)) {
      st = abort(ctx, st, id, events);
    }
  }
  return st;
}

/** Formation de contact d'un élément : sa division (niveau 2), à défaut son plus haut ancêtre. */
function contactFormation(ctx: SimContext, id: string): string {
  const anc = ctx.views.get(id)?.ancestors ?? [];
  return anc.find((a) => ctx.defsById.get(a)?.level === 2) ?? (ctx.defsById.get(id)?.level === 2 ? id : anc[anc.length - 1] ?? id);
}

/** Paires de formations ennemies à moins de la distance d'engagement (par défaut), avec le point de contact le plus serré. */
export function contactPairs(ctx: SimContext, units: Readonly<Record<string, UnitState>>): { keys: string[]; at: Map<string, Vec2> } {
  const range = ctx.scenario.scale.engagementRange_m.default ?? 1000;
  const bySide: Record<string, { id: string; p: Vec2; f: string }[]> = {};
  for (const id of Object.keys(units).sort()) {
    const p = units[id]!.pos;
    const side = ctx.defsById.get(id)?.side;
    if (!p || !side) continue;
    (bySide[side] ??= []).push({ id, p, f: contactFormation(ctx, id) });
  }
  const best = new Map<string, { d: number; at: Vec2 }>();
  const de = bySide.DE ?? [], su = bySide.SU ?? [];
  for (const a of de) for (const b of su) {
    const d = dist(a.p, b.p);
    if (d > range) continue;
    const k = `${a.f}|${b.f}`;
    const cur = best.get(k);
    if (!cur || d < cur.d) best.set(k, { d, at: { x: (a.p.x + b.p.x) / 2, y: (a.p.y + b.p.y) / 2 } });
  }
  const keys = [...best.keys()].sort();
  return { keys, at: new Map(keys.map((k) => [k, best.get(k)!.at])) };
}

/** Résout un tour : ordres des deux camps (dans l'ordre donné), puis les sous-pas. */
export function resolveTurn(ctx: SimContext, start: GameRun, orders: readonly QueuedOrder[]): TurnResult {
  const sc = ctx.scenario.scale;
  const clock = clockOf(ctx);
  const sub = clock.subMin;
  let st: GameRun = start;
  for (const q of orders) st = queueOrder(ctx, st, q);
  const from = st.minute;
  const events: GameEvent[] = [];
  const subTrails: Trails[] = [];
  const subStart: Record<string, UnitState>[] = [];
  for (let s = 0; s < clock.substeps; s++) {
    st = commandPhase(ctx, st, events);
    subStart.push(st.units);
    const cur = st;
    st = stepSandbox(ctx, st, sub, { initiative: (uid) => initiativeOf(ctx, cur, uid), events }) as GameRun;
    subTrails.push(st.trails ?? {});
    // Ordres terminés : plus aucune tâche en cours.
    const busy = new Set(Object.values(st.tasks).map((t) => t.orderId));
    for (const id of Object.keys(st.runtime).sort((a, b) => orderIndex(a) - orderIndex(b))) {
      const rt = st.runtime[id]!;
      if (rt.status !== "active" || busy.has(id)) continue;
      const q = st.queued[id]!;
      st = { ...st, runtime: { ...st.runtime, [id]: { ...rt, status: "done" } } };
      const at = st.units[requestLeaves(ctx, q.req)[0] ?? q.req.target]?.pos;
      events.push(event(st, { side: q.side, kind: "orderDone", units: [q.req.target], pos: at, text: `${name(ctx, q.req.target)} : ${KIND_LABEL[q.req.kind]} terminé${q.req.kind === "defend" || q.req.kind === "line" ? ", en place" : ""}.` }));
    }
    // Contacts établis ou rompus (formations de niveau division).
    const c = contactPairs(ctx, st.units);
    const before = new Set(st.contacts);
    const now = new Set(c.keys);
    for (const k of c.keys) if (!before.has(k)) {
      const [a, b] = k.split("|") as [string, string];
      events.push(event(st, { kind: "contact", units: [a, b], pos: c.at.get(k), text: `Contact : ${name(ctx, a)} et ${name(ctx, b)}.` }));
    }
    for (const k of st.contacts) if (!now.has(k)) {
      const [a, b] = k.split("|") as [string, string];
      events.push(event(st, { kind: "contactLost", units: [a, b], text: `Contact rompu : ${name(ctx, a)} et ${name(ctx, b)}.` }));
    }
    st = { ...st, contacts: c.keys };
  }
  // Trajectoires de l'heure, minute par minute, des éléments qui ont bougé.
  const moved = [...new Set(subTrails.flatMap((t) => Object.keys(t)))].sort();
  const trails: Trails = {};
  for (const id of moved) {
    const arr: Vec2[] = [];
    for (let s = 0; s < subTrails.length; s++) {
      const p0 = subStart[s]![id]?.pos;
      const tr = subTrails[s]![id] ?? (p0 ? Array.from({ length: sub + 1 }, () => ({ ...p0 })) : []);
      arr.push(...(s === 0 ? tr : tr.slice(1)));
    }
    trails[id] = arr;
  }
  updateCommandLinks(st.units, ctx.defsById, sc.levels);
  const turn = st.turn + 1;
  st = { ...st, turn, trails, log: [...st.log, ...events], over: turn >= clock.turns };
  const sides = [...new Set([...ctx.defsById.values()].map((d) => d.side))].sort();
  const replays: Partial<Record<SideId, TurnReplay>> = {};
  // Sans brouillard avant le jalon 7 : chaque camp voit tous les mouvements ; il ne voit que ses propres ordres.
  for (const side of sides) replays[side] = { side, from, to: st.minute, trails, events: events.filter((e) => !e.side || e.side === side) };
  return { state: st, replays, hash: gameHash(st) };
}

/** Empreinte de l'état (sans les trajectoires d'affichage). */
export function gameHash(st: GameRun): string {
  const { trails: _t, ...rest } = st;
  return stateHash(rest);
}

/** Rejoue une partie depuis le début (chargement d'une sauvegarde, contrôle d'intégrité). */
export function replayGame(ctx: SimContext, units: Readonly<Record<string, UnitState>>, seed: number, history: readonly (readonly QueuedOrder[])[]): { state: GameRun; hashes: string[] } {
  let st = createGame(ctx, units, seed);
  const hashes: string[] = [];
  for (const turn of history) {
    const r = resolveTurn(ctx, st, turn);
    st = r.state;
    hashes.push(r.hash);
  }
  return { state: st, hashes };
}
