/**
 * Décomposition des ordres par le QG (CONCEPTION §4, « Décomposition QG » ; décision Q11) : un ordre donné à une formation
 * devient une tâche pour chacun de ses éléments. Pur et prévisualisable (l'interface affiche le résultat avant validation).
 * - Mouvement : chaque élément garde sa place relative dans la formation (simplification : pas de colonne de marche).
 * - Ligne à tenir : répartie entre les éléments de combat au prorata de leur valeur de combat, dans les largeurs
 *   [min, max] de chacun, en gardant une réserve ; QG, artillerie et soutiens se placent derrière leur secteur.
 */
import type { Posture, UnitState, Vec2 } from "../../schema";
import { bearingDeg, dist, distPointPolyline, normalize, pointAlong, polylineLength, projectOnPolyline, slice, sub, type Polyline } from "../core/geom";
import { findPath } from "../systems/pathfind";
import { effectiveValue, frontageRange, holdsFront } from "../systems/front";
import type { SimContext } from "./context";

export interface Task {
  orderId: string;
  kind: "move" | "hold";
  dest: Vec2;
  /** Points de passage restants (le premier est le prochain). */
  path: Vec2[];
  /** Front à tenir à l'arrivée. */
  line?: Polyline;
  /** Cap à l'arrivée (degrés, 0 = nord). */
  facing: number;
  posture: Posture;
  /** Durée estimée du trajet (minutes). */
  eta_min: number;
}

/** Réserve par défaut d'une ligne à tenir : un élément sur trois (C §6.2, design). */
export const DEFAULT_RESERVE_FRACTION = 1 / 3;

/** Profondeurs derrière la ligne (m, design). */
export const DEPTH = { line: 250, reserve: 1500, hq: 1200, artillery: 2500, support: 1500, spread: 400 };

const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function clampToMap(ctx: SimContext, p: Vec2): Vec2 {
  const b = ctx.terrain.bounds;
  const m = 150;
  return { x: Math.min(b.maxX - m, Math.max(b.minX + m, p.x)), y: Math.min(b.maxY - m, Math.max(b.minY + m, p.y)) };
}

/** Tâche de déplacement d'un élément (chemin calculé sur la grille de sa classe de mobilité). */
export function moveTask(
  ctx: SimContext, units: Readonly<Record<string, UnitState>>, id: string, dest: Vec2, orderId: string,
  extra: { line?: Polyline; facing?: number; posture?: Posture; kind?: Task["kind"] } = {},
): Task | null {
  const s = units[id];
  if (!s?.pos) return null;
  const d = clampToMap(ctx, dest);
  const r = findPath(ctx.grid(ctx.mobilityOf(id, s)), s.pos, d);
  if (!r) return null;
  const path = r.path.slice(1);
  const facing = extra.facing ?? (dist(s.pos, d) > 1 ? bearingDeg(s.pos, d) : (s.facing ?? 0));
  // Après un mouvement ordonné, un élément de combat se met en défense (un menu de posture viendra avec les ordres du jalon 4).
  const posture = extra.posture ?? (s.posture === "march" || (s.posture === "reserve" && holdsFront(ctx.defsById.get(id)!)) ? "defend" : s.posture);
  return {
    orderId, kind: extra.kind ?? "move", dest: path.length ? path[path.length - 1]! : d, path, facing, posture, eta_min: r.minutes,
    ...(extra.line ? { line: extra.line } : {}),
  };
}

/**
 * Position actuelle d'une unité : la sienne pour un élément ; pour une formation, celle de son QG, sinon le barycentre de
 * ses éléments (la hiérarchie du contexte est fixe, les positions viennent de l'état).
 */
export function unitPos(ctx: SimContext, units: Readonly<Record<string, UnitState>>, id: string): Vec2 | null {
  const v = ctx.views.get(id);
  if (!v) return null;
  if (v.isLeaf) return units[id]?.pos ?? null;
  const hq = v.leaves.find((l) => ctx.defsById.get(l)!.hqOf === id);
  if (hq && units[hq]?.pos) return units[hq]!.pos!;
  let x = 0;
  let y = 0;
  let n = 0;
  for (const l of v.leaves) {
    const p = units[l]?.pos;
    if (p) { x += p.x; y += p.y; n++; }
  }
  return n ? { x: x / n, y: y / n } : null;
}

/** Mouvement d'une unité ou d'une formation vers `dest` : les éléments gardent leur place relative. */
export function planMove(ctx: SimContext, units: Readonly<Record<string, UnitState>>, target: string, dest: Vec2, orderId: string): Map<string, Task> {
  const v = ctx.views.get(target);
  const out = new Map<string, Task>();
  if (!v) return out;
  const center = unitPos(ctx, units, target) ?? v.pos;
  const facing = bearingDeg(center, dest);
  for (const id of v.leaves) {
    const p = units[id]?.pos;
    if (!p) continue;
    const t = moveTask(ctx, units, id, { x: dest.x + (p.x - center.x), y: dest.y + (p.y - center.y) }, orderId, { facing });
    if (t) out.set(id, t);
  }
  return out;
}

/** Barycentre des éléments ennemis du camp `side` (pour orienter une ligne). */
function enemyCentroid(ctx: SimContext, units: Readonly<Record<string, UnitState>>, side: string): Vec2 | null {
  let x = 0;
  let y = 0;
  let n = 0;
  for (const id of Object.keys(units).sort(byId)) {
    const s = units[id]!;
    if (!s.pos || ctx.defsById.get(id)?.side === side) continue;
    x += s.pos.x; y += s.pos.y; n++;
  }
  return n ? { x: x / n, y: y / n } : null;
}

/** Normale unitaire de la ligne (de sa corde), tournée vers l'ennemi. */
export function lineNormalTowardEnemy(ctx: SimContext, units: Readonly<Record<string, UnitState>>, side: string, line: Polyline): Vec2 {
  const a = line[0]!;
  const b = line[line.length - 1]!;
  const ch = normalize(sub(b, a));
  let n = { x: ch.y, y: -ch.x }; // à droite du sens du tracé
  const e = enemyCentroid(ctx, units, side);
  const mid = pointAlong(line, polylineLength(line) / 2);
  if (e && (n.x * (e.x - mid.x) + n.y * (e.y - mid.y)) < 0) n = { x: -n.x, y: -n.y };
  if (ch.x === 0 && ch.y === 0) n = { x: 0, y: 1 };
  return n;
}

/**
 * Répartit une longueur L entre des éléments au prorata de leurs poids, chacun borné à [min, max] (remplissage itératif).
 * Renvoie les longueurs allouées.
 */
export function allocateWidths(L: number, items: readonly { w: number; min: number; max: number }[]): number[] {
  const n = items.length;
  const alloc = new Array<number>(n).fill(0);
  const fixed = new Array<boolean>(n).fill(false);
  for (let iter = 0; iter < n + 1; iter++) {
    const used = alloc.reduce((s, a, i) => s + (fixed[i] ? a : 0), 0);
    const free = items.map((_, i) => i).filter((i) => !fixed[i]);
    if (free.length === 0) break;
    const wsum = free.reduce((s, i) => s + Math.max(1e-9, items[i]!.w), 0);
    let changed = false;
    for (const i of free) alloc[i] = ((L - used) * Math.max(1e-9, items[i]!.w)) / wsum;
    for (const i of free) {
      const it = items[i]!;
      if (alloc[i]! < it.min) { alloc[i] = it.min; fixed[i] = true; changed = true; }
      else if (alloc[i]! > it.max) { alloc[i] = it.max; fixed[i] = true; changed = true; }
    }
    if (!changed) break;
  }
  return alloc;
}

export interface HoldPlan {
  tasks: Map<string, Task>;
  /** Segment attribué à chaque élément de premier échelon (aperçu). */
  assignments: Map<string, Polyline>;
  reserve: string[];
}

/** Ligne à tenir par une unité ou une formation (C §6.2). */
export function planHold(
  ctx: SimContext, units: Readonly<Record<string, UnitState>>, target: string, line: Polyline, orderId: string,
  reserveFraction = DEFAULT_RESERVE_FRACTION,
): HoldPlan {
  const v = ctx.views.get(target);
  const out: HoldPlan = { tasks: new Map(), assignments: new Map(), reserve: [] };
  if (!v || line.length < 2) return out;
  const side = v.def.side;
  const L = polylineLength(line);
  const n = lineNormalTowardEnemy(ctx, units, side, line);
  const back = (p: Vec2, d: number): Vec2 => ({ x: p.x - n.x * d, y: p.y - n.y * d });
  const facing = bearingDeg({ x: 0, y: 0 }, n);
  const leaves = v.leaves.filter((id) => units[id]?.pos);
  const fighters = leaves.filter((id) => holdsFront(ctx.defsById.get(id)!));
  const support = leaves.filter((id) => !holdsFront(ctx.defsById.get(id)!));

  // Réserve : les éléments les plus éloignés de la ligne (ils arriveraient les derniers).
  let reserveCount = fighters.length >= 3 ? Math.round(fighters.length * reserveFraction) : 0;
  reserveCount = Math.max(0, Math.min(fighters.length - 1, reserveCount));
  const byDistance = [...fighters].sort((a, b) => (distPointPolyline(units[b]!.pos!, line) - distPointPolyline(units[a]!.pos!, line)) || byId(a, b));
  const reserve = new Set(byDistance.slice(0, reserveCount));
  out.reserve = [...reserve].sort(byId);
  const front = fighters.filter((id) => !reserve.has(id));

  // Ordre le long de la ligne : par sous-formation (place de la sous-formation), puis par position de l'élément.
  const along = (p: Vec2): number => projectOnPolyline(p, line).along;
  const groupOf = (id: string): string => {
    const anc = ctx.views.get(id)!.ancestors;
    const k = anc.indexOf(target);
    return k >= 0 && k + 1 < anc.length ? anc[k + 1]! : id;
  };
  const groupPos = (g: string): Vec2 => unitPos(ctx, units, g) ?? units[g]!.pos!;
  front.sort((a, b) => (along(groupPos(groupOf(a))) - along(groupPos(groupOf(b)))) || (along(units[a]!.pos!) - along(units[b]!.pos!)) || byId(a, b));

  // Largeurs : au prorata de la valeur de combat, bornées par les largeurs possibles en défense.
  const items = front.map((id) => {
    const r = frontageRange(ctx.defsById.get(id)!, "defend", ctx.scenario.scale.levels);
    return { w: Math.max(1, effectiveValue(units[id]!, ctx.catalog)), min: r.min, max: r.max };
  });
  const widths = v.isLeaf || front.length === 1 ? [Math.min(items[0]?.max ?? L, Math.max(items[0]?.min ?? L, L))] : allocateWidths(L, items);
  const total = widths.reduce((s, w) => s + w, 0);
  // Créneaux : trous répartis si la ligne est trop longue ; recouvrement si elle est trop courte.
  let cursor = 0;
  const gap = front.length ? (L - total) / front.length : 0;
  front.forEach((id, i) => {
    const w = widths[i]!;
    const slot = gap >= 0 ? w + gap : (L * w) / total;
    const c = cursor + slot / 2;
    cursor += slot;
    const seg = slice(line, Math.max(0, c - w / 2), Math.min(L, c + w / 2));
    const mid = pointAlong(line, c);
    out.assignments.set(id, seg);
    const t = moveTask(ctx, units, id, back(mid, DEPTH.line), orderId, { kind: "hold", line: seg, facing, posture: "defend" });
    if (t) out.tasks.set(id, t);
  });

  // Secteur de chaque sous-formation (milieu de ses segments), pour placer ses soutiens et sa réserve.
  const sectorMid = (formation: string | null): Vec2 => {
    const ids = formation ? front.filter((id) => ctx.views.get(id)!.ancestors.includes(formation) || id === formation) : [];
    if (!ids.length) return pointAlong(line, L / 2);
    let x = 0;
    let y = 0;
    for (const id of ids) {
      const s = out.assignments.get(id)!;
      const m = pointAlong(s, polylineLength(s) / 2);
      x += m.x; y += m.y;
    }
    return { x: x / ids.length, y: y / ids.length };
  };
  const lateral = (k: number, count: number): number => (k - (count - 1) / 2) * DEPTH.spread;
  const tangent = { x: -n.y, y: n.x };
  const placeBehind = (ids: string[], depth: (id: string) => number, posture: (id: string) => Posture, withFront: boolean): void => {
    const groups = new Map<string, string[]>();
    for (const id of [...ids].sort(byId)) {
      const g = ctx.defsById.get(id)!.originalParentId ?? "";
      groups.set(g, [...(groups.get(g) ?? []), id]);
    }
    for (const [g, list] of groups) {
      const anchor = sectorMid(g || null);
      list.forEach((id, k) => {
        const off = lateral(k, list.length);
        const p = back({ x: anchor.x + tangent.x * off, y: anchor.y + tangent.y * off }, depth(id));
        const extra = withFront ? { kind: "hold" as const, facing, posture: posture(id) } : { facing, posture: posture(id) };
        const t = moveTask(ctx, units, id, p, orderId, extra);
        if (t) out.tasks.set(id, t);
      });
    }
  };
  placeBehind([...reserve], () => DEPTH.reserve, () => "reserve", true);
  placeBehind(support, (id) => {
    const b = ctx.defsById.get(id)!.branch;
    if (ctx.defsById.get(id)!.isHQ) return DEPTH.hq;
    return b === "artillery" || b === "rocketArtillery" || b === "spArtillery" ? DEPTH.artillery : DEPTH.support;
  }, (id) => units[id]!.posture === "march" ? "defend" : units[id]!.posture, false);
  return out;
}
