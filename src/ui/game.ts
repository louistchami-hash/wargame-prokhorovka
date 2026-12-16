/**
 * Partie en cours dans le navigateur (bac à sable du jalon 3) : état du moteur dans un signal, ordres et avance du temps.
 * Les règles sont dans sim/ ; ici, on ne fait qu'appeler le moteur et publier le nouvel état.
 */
import { computed, signal } from "@preact/signals";
import type { CounterStatus } from "../render/layers/counters";
import type { UnitDef, UnitState, Vec2 } from "../schema";
import type { SimContext } from "../sim/game/context";
import { splitZone } from "../sim/game/plan";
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
 * Défendre une zone : une seule unité la reçoit entière ; plusieurs unités se la partagent (chaque point à la plus proche).
 * `crossBarriers` : franchir la Psel et les ravins (ordre explicite, Maj au relâcher).
 */
export function issueDefend(targets: readonly string[], ring: Vec2[], crossBarriers = false): void {
  if (!ctx || !game.value || ring.length < 3) return;
  let st = game.value;
  const views = liveViews.value;
  const list = [...targets].sort();
  const parts = list.length === 1 ? [ring] : splitZone(ctx, ring, list.map((t) => views.get(t)!.pos));
  list.forEach((t, k) => { if (parts[k]!.length >= 3) st = issueOrder(ctx!, st, { kind: "defend", target: t, zone: parts[k]!, crossBarriers }); });
  game.value = st;
  notice.value = `Défendre : ${list.length} unité${list.length > 1 ? "s" : ""}${crossBarriers ? " (franchissement de la Psel et des ravins autorisé)" : ""}.`;
}

/** Attaque le long d'un axe : chaque unité suit l'axe tracé, décalé à partir de sa position. */
export function issueAttack(targets: readonly string[], axis: Vec2[]): void {
  if (!ctx || !game.value || axis.length < 2) return;
  let st = game.value;
  const views = liveViews.value;
  const list = [...targets].sort();
  const c = avgPos(list.flatMap((t) => views.get(t)?.leaves ?? []), st.units) ?? axis[0]!;
  for (const t of list) {
    const p = views.get(t)!.pos;
    const off = list.length > 1 ? { x: p.x - c.x, y: p.y - c.y } : { x: 0, y: 0 };
    const shifted = axis.map((q) => ({ x: q.x + off.x, y: q.y + off.y }));
    // L'axe part de l'unité.
    const a = Math.hypot(shifted[0]!.x - p.x, shifted[0]!.y - p.y) > 200 ? [p, ...shifted] : [p, ...shifted.slice(1)];
    st = issueOrder(ctx, st, { kind: "attack", target: t, axis: a });
  }
  game.value = st;
  notice.value = `Attaque : ${list.length} unité${list.length > 1 ? "s" : ""}.`;
}

/** Ligne de front (outil de placement) : les unités se répartissent le long du tracé, face à l'ennemi. */
export function issueLine(targets: readonly string[], line: Vec2[]): void {
  if (!ctx || !game.value || line.length < 2 || targets.length === 0) return;
  game.value = issueOrder(ctx, game.value, { kind: "line", target: [...targets].sort()[0]!, targets: [...targets].sort(), line });
  notice.value = `Ligne de front : ${targets.length} unité${targets.length > 1 ? "s" : ""} se déploient le long du tracé.`;
}

export function issueReserve(targets: readonly string[]): void {
  if (!ctx || !game.value || targets.length === 0) return;
  let st = game.value;
  for (const t of [...targets].sort()) st = issueOrder(ctx, st, { kind: "reserve", target: t });
  game.value = st;
  notice.value = `Mise en réserve : ${targets.length} unité${targets.length > 1 ? "s" : ""}.`;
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
  initialValue = null;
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

/** Pastilles d'état, de la plus importante à la moins importante (alertes d'abord). */
export const BADGES = [
  { glyph: "⊘", label: "hors ravitaillement", test: (u: UnitState) => !u.supply.inSupply },
  { glyph: "!", label: "désorganisé", test: (u: UnitState) => u.disorganization >= 30 || u.cohesion < 35 },
  { glyph: "≡", label: "retranché", test: (u: UnitState) => u.entrenchment >= 0.3 },
  { glyph: "R", label: "en réserve", test: (u: UnitState) => u.posture === "reserve" },
] as const;

let initialValue: Map<string, number> | null = null;

/** Force (0 à 5 points, 1 point = 20 % de la valeur de combat de départ) et pastilles de chaque unité. */
export const unitStatus = computed<Map<string, CounterStatus & { ratio: number; labels: string[] }>>(() => {
  const g = game.value;
  const out = new Map<string, CounterStatus & { ratio: number; labels: string[] }>();
  if (!g || !ctx) return out;
  const c = ctx;
  const views = liveViews.value;
  const leafValue = new Map<string, number>();
  for (const id of Object.keys(g.units).sort()) leafValue.set(id, effectiveValue(g.units[id]!, c.catalog));
  const sum = (leaves: readonly string[]): number => leaves.reduce((s2, l) => s2 + (leafValue.get(l) ?? 0), 0);
  if (!initialValue) {
    initialValue = new Map();
    for (const [id, v] of views) initialValue.set(id, sum(v.leaves));
  }
  for (const [id, v] of views) {
    const init = initialValue.get(id) ?? 0;
    const now = sum(v.leaves);
    const ratio = init > 0 ? now / init : 1;
    const pips = now <= 0 ? 0 : Math.max(1, Math.min(5, Math.round(ratio * 5)));
    const present = BADGES.filter((b) => {
      const n = v.leaves.filter((l) => g.units[l] && b.test(g.units[l]!)).length;
      return n > 0 && n * 2 >= v.leaves.length;
    });
    out.set(id, { pips, badges: present.map((b) => b.glyph), ratio, labels: present.map((b) => b.label) });
  }
  return out;
});
