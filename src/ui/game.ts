/**
 * Partie en cours dans le navigateur (bac à sable du jalon 3) : état du moteur dans un signal, ordres et avance du temps.
 * Les règles sont dans sim/ ; ici, on ne fait qu'appeler le moteur et publier le nouvel état.
 */
import { computed, signal } from "@preact/signals";
import type { Handle } from "../render/layers/orders";
import type { UnitDef, UnitState, Vec2 } from "../schema";
import { polylineLength, projectOnPolyline, slice } from "../sim/core/geom";
import type { SimContext } from "../sim/game/context";
import { DEFAULT_RESERVE_FRACTION } from "../sim/game/plan";
import { cancelTasks, createSandbox, issueOrder, stepSandbox, type OrderRequest, type SandboxState } from "../sim/game/sandbox";
import { buildUnitViews, type UnitView } from "../sim/scenario/unitViews";
import { effectiveValue } from "../sim/systems/front";

let ctx: SimContext | null = null;
let defs: readonly UnitDef[] = [];
let initial: SandboxState | null = null;

export const game = signal<SandboxState | null>(null);
export const liveViews = computed<Map<string, UnitView>>(() => {
  const g = game.value;
  return g ? buildUnitViews(defs, g.units) : new Map();
});
/** Réserve gardée par une ligne tracée (C §6.2) : fraction des éléments de combat. */
export const reserveFraction = signal<number>(DEFAULT_RESERVE_FRACTION);
/** Message bref affiché dans la barre du bac à sable. */
export const notice = signal<string>("");

export function initGame(c: SimContext, units: Readonly<Record<string, UnitState>>, allDefs: readonly UnitDef[]): void {
  ctx = c;
  defs = allDefs;
  initial = createSandbox(c, units);
  game.value = initial;
}

export function simContext(): SimContext {
  if (!ctx) throw new Error("partie non initialisée");
  return ctx;
}

/** Unités de la sélection qui ne sont pas incluses dans une autre unité sélectionnée. */
export function topLevel(ids: readonly string[], views: ReadonlyMap<string, UnitView>): string[] {
  const set = new Set(ids);
  return ids.filter((id) => !(views.get(id)?.ancestors ?? []).some((a) => set.has(a)));
}

export function issue(req: OrderRequest): void {
  if (!ctx || !game.value) return;
  game.value = issueOrder(ctx, game.value, req);
}

/** Mouvement de plusieurs unités d'un même déplacement (elles gardent leurs places relatives). */
export function issueMoveGroup(targets: readonly string[], delta: Vec2): void {
  if (!ctx || !game.value) return;
  let st = game.value;
  const views = liveViews.value;
  for (const t of [...targets].sort()) {
    const p = views.get(t)?.pos;
    if (p) st = issueOrder(ctx, st, { kind: "move", target: t, dest: { x: p.x + delta.x, y: p.y + delta.y } });
  }
  game.value = st;
  notice.value = `Ordre de mouvement : ${targets.length} unité${targets.length > 1 ? "s" : ""}.`;
}

/**
 * Ligne à tenir pour la sélection : une seule unité la reçoit entière ; plusieurs unités se la partagent au prorata de leur
 * valeur de combat, dans l'ordre où elles se trouvent le long de la ligne (chacune la répartit ensuite entre ses éléments).
 */
export function issueHoldGroup(targets: readonly string[], line: Vec2[]): void {
  if (!ctx || !game.value || line.length < 2) return;
  const c = ctx;
  let st = game.value;
  const views = liveViews.value;
  const rf = reserveFraction.value;
  if (targets.length === 1) {
    st = issueOrder(c, st, { kind: "hold", target: targets[0]!, line, reserveFraction: rf });
  } else {
    const L = polylineLength(line);
    const items = [...targets]
      .map((t) => {
        const v = views.get(t)!;
        const w = v.leaves.reduce((s, l) => s + effectiveValue(st.units[l]!, c.catalog), 0);
        return { t, w: Math.max(1, w), along: projectOnPolyline(v.pos, line).along };
      })
      .sort((a, b) => (a.along - b.along) || (a.t < b.t ? -1 : 1));
    const total = items.reduce((s, x) => s + x.w, 0);
    let d0 = 0;
    for (const it of items) {
      const d1 = d0 + (L * it.w) / total;
      st = issueOrder(c, st, { kind: "hold", target: it.t, line: slice(line, d0, d1), reserveFraction: rf });
      d0 = d1;
    }
  }
  game.value = st;
  notice.value = `Ligne à tenir : ${(polylineLength(line) / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km, ${targets.length} unité${targets.length > 1 ? "s" : ""}.`;
}

export function advance(minutes = 10): void {
  if (!ctx || !game.value) return;
  const t0 = performance.now();
  game.value = stepSandbox(ctx, game.value, minutes);
  const moving = Object.keys(game.value.tasks).length;
  notice.value = `+${minutes} min (${Math.round(performance.now() - t0)} ms) · ${moving} élément${moving > 1 ? "s" : ""} en mouvement.`;
}

export function cancelOrders(ids: readonly string[]): void {
  if (!game.value) return;
  const views = liveViews.value;
  const leaves = [...new Set(ids.flatMap((id) => views.get(id)?.leaves ?? []))];
  game.value = cancelTasks(game.value, leaves);
  notice.value = "Ordres annulés.";
}

export function resetGame(): void {
  if (initial) game.value = initial;
  notice.value = "Retour à 05:00.";
}

/** Heure affichée (heure de Moscou) : la partie commence à 05:00. */
export function clockLabel(minute: number): string {
  const t = 5 * 60 + minute;
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function avgPos(ids: readonly string[], units: Readonly<Record<string, UnitState>>): Vec2 | null {
  let x = 0;
  let y = 0;
  let n = 0;
  for (const id of ids) {
    const p = units[id]?.pos;
    if (p) { x += p.x; y += p.y; n++; }
  }
  return n ? { x: x / n, y: y / n } : null;
}

/** Poignées d'étirement des unités sélectionnées : bouts du front d'un élément arrêté, bouts de la ligne d'une formation. */
export function handlesFor(ids: readonly string[], st: SandboxState | null, views: ReadonlyMap<string, UnitView>): Handle[] {
  if (!st || ids.length > 30) return [];
  const out: Handle[] = [];
  for (const id of ids) {
    const v = views.get(id);
    if (!v) continue;
    if (v.isLeaf) {
      const f = st.units[id]?.front?.line;
      if (!f || f.length < 2 || st.tasks[id]) continue;
      const a = f[0]!;
      const b = f[f.length - 1]!;
      out.push({ owner: id, end: 0, pos: a, other: b, kind: "front" }, { owner: id, end: 1, pos: b, other: a, kind: "front" });
      continue;
    }
    const o = [...st.orders].reverse().find((x) => x.target === id);
    if (o?.kind !== "hold" || o.line.length < 2) continue;
    const a = o.line[0]!;
    const b = o.line[o.line.length - 1]!;
    out.push({ owner: id, end: 0, pos: a, other: b, kind: "order" }, { owner: id, end: 1, pos: b, other: a, kind: "order" });
  }
  return out;
}
