/**
 * Décomposition des ordres par le QG (CONCEPTION §4, « Décomposition QG » ; décision Q11) : un ordre donné à une formation
 * devient une tâche pour chacun de ses éléments. Pur et prévisualisable (l'interface affiche le résultat avant validation).
 * - Mouvement : chaque élément garde sa place relative dans la formation (simplification : pas de colonne de marche).
 * - Défendre une zone (empreinte) : coupée par le terrain, répartie en échelons dans la profondeur (parts « design » par
 *   camp), chaque échelon partagé en secteurs au prorata de la valeur de combat ; soutiens et QG à l'arrière.
 * - Attaquer : premier échelon jusqu'au bout de l'axe, second échelon derrière sur le même axe, réserve en retrait.
 */
import type { Echelons, Posture, UnitState, Vec2 } from "../../schema";
import { bearingDeg, dist, normalize, pointAlong, polylineLength, sub, type Polyline } from "../core/geom";
import { cellIndex, cellPos, contours } from "../systems/fields";
import { rasterizePolygon } from "../systems/costGrid";
import { findPath, segmentMinutes } from "../systems/pathfind";
import { effectiveValue, holdsFront } from "../systems/front";
import type { SimContext } from "./context";

export interface TaskZone { ring: Polyline; width_km: number; depth_km: number; area_km2: number }

export interface Task {
  orderId: string;
  kind: "move" | "defend" | "attack" | "reserve";
  dest: Vec2;
  /** Points de passage restants (le premier est le prochain). */
  path: Vec2[];
  /** Zone à tenir à l'arrivée (ordre « défendre »). */
  zone?: TaskZone;
  /** Cap à l'arrivée (degrés, 0 = nord). */
  facing: number;
  posture: Posture;
  /** Durée estimée du trajet (minutes), attente de départ comprise. */
  eta_min: number;
  /** Attente avant de partir (minutes) : place dans la colonne de marche. */
  wait_min?: number;
}

/** Parts des échelons quand le scénario n'en donne pas (design). */
export const DEFAULT_ECHELONS: Echelons = { first: 2 / 3, second: 0, reserve: 1 / 3 };

const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function clampToMap(ctx: SimContext, p: Vec2): Vec2 {
  const b = ctx.terrain.bounds;
  const m = 150;
  return { x: Math.min(b.maxX - m, Math.max(b.minX + m, p.x)), y: Math.min(b.maxY - m, Math.max(b.minY + m, p.y)) };
}

/** Tâche de déplacement d'un élément (chemin calculé sur la grille de sa classe de mobilité). */
export function moveTask(
  ctx: SimContext, units: Readonly<Record<string, UnitState>>, id: string, dest: Vec2, orderId: string,
  extra: { zone?: TaskZone; facing?: number; posture?: Posture; kind?: Task["kind"]; via?: Vec2[]; follow?: Vec2[]; wait?: number } = {},
): Task | null {
  const s = units[id];
  if (!s?.pos) return null;
  const d = clampToMap(ctx, dest);
  // Chemin par les points de passage éventuels (axe d'attaque), puis jusqu'à la destination.
  const g = ctx.grid(ctx.mobilityOf(id, s));
  const stops = [...(extra.via ?? []).map((p) => clampToMap(ctx, p)), d];
  let from = s.pos;
  const path: Vec2[] = [];
  let minutes = 0;
  // Colonne de marche : rejoindre l'itinéraire de tête, le suivre, puis gagner sa place (si la classe peut l'emprunter).
  const follow = extra.follow;
  if (follow && follow.length > 1 && follow.every((p, i) => i === 0 || Number.isFinite(segmentMinutes(g, follow[i - 1]!, p)))) {
    const r0 = findPath(g, from, follow[0]!);
    if (r0) {
      path.push(...r0.path.slice(1), ...follow.slice(1));
      minutes += r0.minutes;
      for (let i = 1; i < follow.length; i++) minutes += segmentMinutes(g, follow[i - 1]!, follow[i]!);
      from = follow[follow.length - 1]!;
    }
  }
  for (const stop of stops) {
    let r = findPath(g, from, stop);
    // Destination hors d'atteinte pour cette classe : on y va par le chemin le plus proche possible, à pied si besoin.
    if (!r) r = findPath(ctx.grid("foot"), from, stop);
    if (!r) return null;
    path.push(...r.path.slice(1));
    minutes += r.minutes;
    from = r.path[r.path.length - 1]!;
  }
  const facing = extra.facing ?? (dist(s.pos, d) > 1 ? bearingDeg(s.pos, d) : (s.facing ?? 0));
  // Après un mouvement ordonné, un élément de combat se met en défense (un menu de posture viendra avec les ordres du jalon 4).
  const posture = extra.posture ?? (s.posture === "march" || (s.posture === "reserve" && holdsFront(ctx.defsById.get(id)!)) ? "defend" : s.posture);
  return {
    orderId, kind: extra.kind ?? "move", dest: path.length ? path[path.length - 1]! : d, path, facing, posture,
    eta_min: (minutes + (extra.wait ?? 0)) / Math.max(0.2, speedFactor(ctx, units, id, 0)),
    ...(extra.zone ? { zone: extra.zone } : {}), ...(extra.wait ? { wait_min: extra.wait } : {}),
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

/** Espacement des éléments dans une colonne de marche (m, design). */
export const COLUMN_GAP_M = 400;

/**
 * Mouvement d'une unité ou d'une formation vers `dest`. Une formation marche en COLONNE (C §9.1, CONCEPTION §4) : la tête
 * suit l'itinéraire le plus rapide (routes), les éléments la rejoignent l'un après l'autre, espacés, puis gagnent leur
 * place autour de la destination (places relatives resserrées).
 */
export function planMove(ctx: SimContext, units: Readonly<Record<string, UnitState>>, target: string, dest: Vec2, orderId: string): Map<string, Task> {
  const v = ctx.views.get(target);
  const out = new Map<string, Task>();
  if (!v) return out;
  const center = unitPos(ctx, units, target) ?? v.pos;
  const facing = bearingDeg(center, dest);
  const leaves = v.leaves.filter((id) => units[id]?.pos);
  if (v.isLeaf || leaves.length === 1) {
    const t = moveTask(ctx, units, leaves[0]!, dest, orderId, { facing });
    if (t) out.set(leaves[0]!, t);
    return out;
  }
  const lead = leaves.find((l) => ctx.defsById.get(l)!.hqOf === target) ?? leaves[0]!;
  const leadGrid = ctx.grid(ctx.mobilityOf(lead, units[lead]!));
  const route = findPath(leadGrid, center, dest)?.path ?? null;
  // Ordre de marche : les plus proches de la tête d'abord (QG en tête de la seconde moitié).
  const order = [...leaves].sort((a, b) => (dist(units[a]!.pos!, center) - dist(units[b]!.pos!, center)) || (a < b ? -1 : 1));
  order.forEach((id, k) => {
    const p = units[id]!.pos!;
    const slot = { x: dest.x + (p.x - center.x) * 0.6, y: dest.y + (p.y - center.y) * 0.6 };
    // Attente : temps pour que les éléments précédents s'engagent (vitesse sur route de la classe).
    const rate = ctx.scenario.scale.marchRate_kmh.rates[ctx.mobilityOf(id, units[id]!)]?.road ?? 4;
    const wait = route ? Math.round((k * COLUMN_GAP_M) / ((rate * 1000) / 60)) : 0;
    const t = moveTask(ctx, units, id, slot, orderId, { facing, ...(route ? { follow: route, wait } : {}) });
    if (t) out.set(id, t);
  });
  return out;
}

/** Nuit (design) : de 21:30 à 04:30, heure de Moscou ; la partie commence à 05:00. */
export function isNight(minute: number): boolean {
  const t = (5 * 60 + minute) % (24 * 60);
  return t >= 21 * 60 + 30 || t < 4 * 60 + 30;
}

/** Distance au-dessous de laquelle un élément est « au contact » d'un ennemi (m, design). */
export const CONTACT_M = 1500;

/**
 * Facteur de vitesse d'un élément selon son état (C §9.1, design) : fatigue et désorganisation le ralentissent jusqu'à
 * moitié, la nuit et le contact divisent la vitesse par deux.
 */
export function speedFactor(ctx: SimContext, units: Readonly<Record<string, UnitState>>, id: string, minute: number): number {
  const s = units[id];
  if (!s) return 1;
  let f = (1 - s.fatigue / 200) * (1 - s.disorganization / 200);
  if (isNight(minute)) f *= 0.5;
  const side = ctx.defsById.get(id)?.side;
  if (s.pos) {
    for (const [oid, o] of Object.entries(units)) {
      if (!o.pos || ctx.defsById.get(oid)?.side === side) continue;
      const dx = o.pos.x - s.pos.x, dy = o.pos.y - s.pos.y;
      if (dx * dx + dy * dy < CONTACT_M * CONTACT_M) { f *= 0.5; break; }
    }
  }
  return f;
}

/**
 * Ligne de front (outil de placement, demande du 2026-12-16) : les éléments de combat des unités données se répartissent le
 * long du tracé, face à l'ennemi, au prorata de leur valeur de combat ; soutiens et QG 800 m derrière. Le tracé n'est pas
 * gardé : seuls les mouvements le sont.
 */
export function planLine(ctx: SimContext, units: Readonly<Record<string, UnitState>>, targets: readonly string[], line: Polyline, orderId: string): Map<string, Task> {
  const out = new Map<string, Task>();
  if (line.length < 2) return out;
  const L = polylineLength(line);
  const leaves = [...new Set(targets.flatMap((t) => ctx.views.get(t)?.leaves ?? []))].filter((id) => units[id]?.pos).sort();
  const fighters = leaves.filter((id) => holdsFront(ctx.defsById.get(id)!));
  const support = leaves.filter((id) => !holdsFront(ctx.defsById.get(id)!));
  const side = ctx.defsById.get(leaves[0] ?? targets[0]!)?.side ?? "";
  const a = line[0]!, b = line[line.length - 1]!;
  const ch = normalize(sub(b, a));
  let n = { x: ch.y, y: -ch.x };
  const enemy = enemyCentroid(ctx, units, side);
  const mid = pointAlong(line, L / 2);
  if (enemy && n.x * (enemy.x - mid.x) + n.y * (enemy.y - mid.y) < 0) n = { x: -n.x, y: -n.y };
  const facing = bearingDeg({ x: 0, y: 0 }, n);
  // Ordre le long du tracé : projection de la position actuelle sur la corde.
  const proj = (p: Vec2): number => (p.x - a.x) * ch.x + (p.y - a.y) * ch.y;
  const ordered = [...fighters].sort((x, y) => (proj(units[x]!.pos!) - proj(units[y]!.pos!)) || (x < y ? -1 : 1));
  const w = ordered.map((id) => Math.max(1, effectiveValue(units[id]!, ctx.catalog)));
  const total = w.reduce((s2, x) => s2 + x, 0);
  let acc = 0;
  ordered.forEach((id, k) => {
    const d = ((acc + w[k]! / 2) / total) * L;
    acc += w[k]!;
    const t = moveTask(ctx, units, id, pointAlong(line, d), orderId, { facing, posture: "defend" });
    if (t) out.set(id, t);
  });
  support.forEach((id, k) => {
    const d = ((k + 0.5) / support.length) * L;
    const p = pointAlong(line, d);
    const t = moveTask(ctx, units, id, { x: p.x - n.x * 800, y: p.y - n.y * 800 }, orderId, { facing });
    if (t) out.set(id, t);
  });
  return out;
}

/** Barycentre des éléments ennemis du camp `side` (pour orienter une zone). */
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

/** Nombre d'éléments par échelon (au moins un en premier échelon). */
export function echelonCounts(n: number, e: Echelons): [number, number, number] {
  if (n <= 0) return [0, 0, 0];
  const total = e.first + e.second + e.reserve || 1;
  let n1 = Math.max(1, Math.round((n * e.first) / total));
  let n2 = Math.round((n * e.second) / total);
  if (n1 + n2 > n) n2 = Math.max(0, n - n1);
  if (n1 > n) n1 = n;
  return [n1, n2, n - n1 - n2];
}

export interface DefendPlan {
  tasks: Map<string, Task>;
  /** Empreinte réelle (après découpe par le terrain). */
  footprint: Polyline[];
  /** Sous-zone de chaque élément de combat. */
  assignments: Map<string, Polyline>;
  echelon: Map<string, 1 | 2 | 3>;
  /** Séparations entre échelons (segments en travers de l'empreinte), et cap vers l'ennemi. */
  bands: Polyline[];
  facing: number;
  width_km: number;
  depth_km: number;
}

/** Contour lissé d'un ensemble de cellules (le plus grand anneau). */
function maskRings(ctx: SimContext, cells: ReadonlySet<number>): Polyline[] {
  const g = ctx.zoneGrid;
  const s = new Float32Array(g.cols * g.rows).fill(-0.5);
  for (const i of cells) {
    const c = i % g.cols;
    const r = (i - c) / g.cols;
    let a = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr; const cc = c + dc;
      if (rr >= 0 && cc >= 0 && rr < g.rows && cc < g.cols && cells.has(rr * g.cols + cc)) a++;
    }
    s[i] = a / 9 - 0.5;
  }
  return contours(g, s, 2).sort((a, b) => b.length - a.length);
}

/**
 * Défendre une zone : `ring` tracé par le joueur. Sans `crossBarriers`, on ne garde que la partie de la zone accessible
 * depuis l'unité sans franchir la Psel ni un ravin (une zone s'arrête à la rivière).
 */
export function planDefend(
  ctx: SimContext, units: Readonly<Record<string, UnitState>>, target: string, ring: Polyline, orderId: string,
  echelons: Echelons, crossBarriers = false,
): DefendPlan {
  const v = ctx.views.get(target);
  const empty: DefendPlan = { tasks: new Map(), footprint: [], assignments: new Map(), echelon: new Map(), bands: [], facing: 0, width_km: 0, depth_km: 0 };
  const origin = unitPos(ctx, units, target);
  if (!v || !origin || ring.length < 3) return empty;
  const g = ctx.zoneGrid;
  const bar = ctx.zoneBarriers;
  const inside = new Set<number>();
  rasterizePolygon(g, [ring], (i) => { if (bar[i] !== 2 || crossBarriers) inside.add(i); });
  if (inside.size === 0) return empty;
  let cells: Set<number>;
  if (crossBarriers) cells = inside;
  else {
    // Remplissage depuis la cellule de la zone la plus proche de l'unité (4 voisins, sans franchir de barrière).
    let start = cellIndex(g, origin);
    if (!inside.has(start)) {
      let bd = Infinity;
      for (const i of [...inside].sort((a, b) => a - b)) { const d = dist(cellPos(g, i), origin); if (d < bd) { bd = d; start = i; } }
    }
    cells = new Set([start]);
    const stack = [start];
    while (stack.length) {
      const i = stack.pop()!;
      const c = i % g.cols;
      for (const j of [i + 1, i - 1, i + g.cols, i - g.cols]) {
        if (j < 0 || j >= g.cols * g.rows || cells.has(j) || !inside.has(j)) continue;
        if ((j === i + 1 && c === g.cols - 1) || (j === i - 1 && c === 0)) continue;
        if (bar[j] && !bar[i]) continue; // on ne franchit ni la Psel ni un ravin
        cells.add(j);
        stack.push(j);
      }
    }
  }
  const sorted = [...cells].sort((a, b) => a - b);
  let cx = 0;
  let cy = 0;
  for (const i of sorted) { const p = cellPos(g, i); cx += p.x; cy += p.y; }
  const center = { x: cx / sorted.length, y: cy / sorted.length };
  const enemy = enemyCentroid(ctx, units, v.def.side);
  const f = enemy && dist(enemy, center) > 1 ? normalize(sub(enemy, center)) : { x: 0, y: 1 };
  const sd = { x: -f.y, y: f.x };
  const A = (p: Vec2): number => (p.x - center.x) * f.x + (p.y - center.y) * f.y;
  const W = (p: Vec2): number => (p.x - center.x) * sd.x + (p.y - center.y) * sd.y;
  let amin = Infinity, amax = -Infinity, wmin = Infinity, wmax = -Infinity;
  for (const i of sorted) { const p = cellPos(g, i); const a = A(p); const w = W(p); amin = Math.min(amin, a); amax = Math.max(amax, a); wmin = Math.min(wmin, w); wmax = Math.max(wmax, w); }
  const depth = Math.max(g.cell, amax - amin + g.cell);
  const width = Math.max(g.cell, wmax - wmin + g.cell);
  const at = (a: number, w: number): Vec2 => ({ x: center.x + f.x * a + sd.x * w, y: center.y + f.y * a + sd.y * w });
  const facing = bearingDeg({ x: 0, y: 0 }, f);

  const leaves = v.leaves.filter((id) => units[id]?.pos);
  const fighters = leaves.filter((id) => holdsFront(ctx.defsById.get(id)!));
  const support = leaves.filter((id) => !holdsFront(ctx.defsById.get(id)!));
  // Les plus avancés forment le premier échelon.
  const order = [...fighters].sort((a, b) => (A(units[b]!.pos!) - A(units[a]!.pos!)) || byId(a, b));
  const [n1, n2] = v.isLeaf ? [1, 0] : echelonCounts(order.length, echelons);
  const groups: string[][] = [order.slice(0, n1), order.slice(n1, n1 + n2), order.slice(n1 + n2)];
  // Bandes de profondeur : premier échelon devant (40 %), second au milieu (30 %), réserve à l'arrière.
  const cut1 = amax - (n2 + groups[2]!.length === 0 ? depth : depth * 0.4);
  const cut2 = amax - (groups[2]!.length === 0 ? depth : depth * 0.7);
  const bandOf = (a: number): 1 | 2 | 3 => (a >= cut1 ? 1 : a >= cut2 && n2 > 0 ? 2 : groups[2]!.length ? 3 : n2 > 0 ? 2 : 1);
  const out: DefendPlan = { ...empty, facing, width_km: width / 1000, depth_km: depth / 1000 };
  out.footprint = maskRings(ctx, cells);
  if (groups[2]!.length || n2 > 0) out.bands.push([at(cut1, wmin - g.cell), at(cut1, wmax + g.cell)]);
  if (n2 > 0 && groups[2]!.length) out.bands.push([at(cut2, wmin - g.cell), at(cut2, wmax + g.cell)]);

  groups.forEach((list, k) => {
    if (!list.length) return;
    const band = (k + 1) as 1 | 2 | 3;
    const bandCells = sorted.filter((i) => bandOf(A(cellPos(g, i))) === band);
    const pool = bandCells.length ? bandCells : sorted;
    let bw0 = Infinity, bw1 = -Infinity;
    for (const i of pool) { const w = W(cellPos(g, i)); bw0 = Math.min(bw0, w); bw1 = Math.max(bw1, w); }
    // Secteurs latéraux au prorata de la valeur de combat, dans l'ordre des positions actuelles.
    const items = [...list].sort((a, b) => (W(units[a]!.pos!) - W(units[b]!.pos!)) || byId(a, b));
    const weights = items.map((id) => Math.max(1, effectiveValue(units[id]!, ctx.catalog)));
    const total = weights.reduce((s2, x) => s2 + x, 0);
    let w0 = bw0 - g.cell / 2;
    items.forEach((id, n) => {
      const w1 = n === items.length - 1 ? bw1 + g.cell : w0 + ((bw1 - bw0 + g.cell) * weights[n]!) / total;
      const mine = new Set(pool.filter((i) => { const w = W(cellPos(g, i)); return w >= w0 && w < w1; }));
      const sub0 = mine.size ? mine : new Set(pool);
      let sx = 0, sy = 0;
      const subSorted = [...sub0].sort((a, b) => a - b);
      for (const i of subSorted) { const p = cellPos(g, i); sx += p.x; sy += p.y; }
      let dest = { x: sx / subSorted.length, y: sy / subSorted.length };
      if (!sub0.has(cellIndex(g, dest))) {
        let bd = Infinity;
        for (const i of subSorted) { const d = dist(cellPos(g, i), dest); if (d < bd) { bd = d; dest = cellPos(g, i); } }
      }
      const rings = maskRings(ctx, sub0);
      const area = (sub0.size * g.cell * g.cell) / 1e6;
      let a0 = Infinity, a1 = -Infinity;
      for (const i of subSorted) { const a = A(cellPos(g, i)); a0 = Math.min(a0, a); a1 = Math.max(a1, a); }
      const zone: TaskZone = { ring: rings[0] ?? [], width_km: (w1 - w0) / 1000, depth_km: (a1 - a0 + g.cell) / 1000, area_km2: area };
      out.echelon.set(id, band);
      if (rings[0]) out.assignments.set(id, rings[0]);
      const t = moveTask(ctx, units, id, dest, orderId, { kind: band === 3 ? "reserve" : "defend", facing, posture: band === 3 ? "reserve" : "defend", ...(band === 3 ? {} : { zone }) });
      if (t) out.tasks.set(id, t);
      w0 = w1;
    });
  });

  // Soutiens à l'arrière, étalés en largeur (design) : artillerie à 25 % de la profondeur, QG à 15 %, autres à 35 %.
  const rear = [...support].sort(byId);
  rear.forEach((id, k) => {
    const d = ctx.defsById.get(id)!;
    const frac = d.isHQ ? 0.15 : d.branch === "artillery" || d.branch === "rocketArtillery" || d.branch === "spArtillery" ? 0.25 : 0.35;
    const lat = wmin + ((k + 0.5) / rear.length) * (wmax - wmin);
    let p = at(amin + depth * frac, d.isHQ && d.hqOf === target ? (wmin + wmax) / 2 : lat);
    if (!cells.has(cellIndex(g, p))) {
      let bd = Infinity;
      for (const i of sorted) { const q = cellPos(g, i); const dd = dist(q, p); if (dd < bd) { bd = dd; p = q; } }
    }
    const t = moveTask(ctx, units, id, p, orderId, { facing, posture: "defend" });
    if (t) out.tasks.set(id, t);
  });
  return out;
}

export interface AttackPlan { tasks: Map<string, Task>; echelon: Map<string, 1 | 2 | 3> }

/** Attaque le long d'un axe : premier échelon jusqu'au bout, second à 60 %, réserve à 25 % ; soutiens sur place. */
export function planAttack(
  ctx: SimContext, units: Readonly<Record<string, UnitState>>, target: string, axis: Polyline, orderId: string, echelons: Echelons,
): AttackPlan {
  const v = ctx.views.get(target);
  const out: AttackPlan = { tasks: new Map(), echelon: new Map() };
  if (!v || axis.length < 2) return out;
  const L = polylineLength(axis);
  const end = axis[axis.length - 1]!;
  const tangentAt = (d: number): Vec2 => normalize(sub(pointAlong(axis, Math.min(L, d + 50)), pointAlong(axis, Math.max(0, d - 50))));
  const fighters = v.leaves.filter((id) => units[id]?.pos && holdsFront(ctx.defsById.get(id)!));
  const order = [...fighters].sort((a, b) => (dist(units[a]!.pos!, end) - dist(units[b]!.pos!, end)) || byId(a, b));
  const [n1, n2] = v.isLeaf ? [1, 0] : echelonCounts(order.length, echelons);
  const groups = [order.slice(0, n1), order.slice(n1, n1 + n2), order.slice(n1 + n2)];
  const stops = [1, 0.6, 0.25];
  groups.forEach((list, k) => {
    const d = L * stops[k]!;
    const t = tangentAt(d);
    const nrm = { x: -t.y, y: t.x };
    const base = pointAlong(axis, d);
    const facing = bearingDeg({ x: 0, y: 0 }, t);
    list.forEach((id, n) => {
      const off = (n - (list.length - 1) / 2) * 500; // design : 500 m entre éléments
      const dest = { x: base.x + nrm.x * off, y: base.y + nrm.y * off };
      // Points de passage : les sommets intermédiaires de l'axe avant la destination, décalés de la même façon.
      let acc = 0;
      const via: Vec2[] = [];
      for (let i = 1; i < axis.length - 1; i++) {
        acc += dist(axis[i - 1]!, axis[i]!);
        if (acc < d - 1) via.push({ x: axis[i]!.x + nrm.x * off, y: axis[i]!.y + nrm.y * off });
      }
      const posture: Posture = k === 0 ? "attack" : k === 1 ? "advance" : "reserve";
      const task = moveTask(ctx, units, id, dest, orderId, { kind: k === 2 ? "reserve" : "attack", facing, posture, via });
      if (task) { out.tasks.set(id, task); out.echelon.set(id, (k + 1) as 1 | 2 | 3); }
    });
  });
  return out;
}

/**
 * Partage d'une zone tracée entre plusieurs unités sélectionnées : chaque cellule va à l'unité la plus proche (sans
 * superposition). Renvoie le contour de la part de chacune (dans l'ordre des `centers`).
 */
export function splitZone(ctx: SimContext, ring: Polyline, centers: readonly Vec2[]): Polyline[] {
  const g = ctx.zoneGrid;
  const parts = centers.map(() => new Set<number>());
  rasterizePolygon(g, [ring], (i) => {
    const p = cellPos(g, i);
    let best = 0;
    let bd = Infinity;
    centers.forEach((c, k) => { const d = dist(c, p); if (d < bd) { bd = d; best = k; } });
    parts[best]!.add(i);
  });
  return parts.map((cells) => (cells.size ? maskRings(ctx, cells)[0] ?? [] : []));
}
