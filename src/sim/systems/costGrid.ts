/**
 * Grille de coût du mouvement (CONCEPTION §4, « Mouvement ») : pour une classe de mobilité, le temps en minutes pour
 * traverser chaque cellule (Infinity : infranchissable). Grille interne invisible (pas `gridCell_m` du scénario).
 * - Zones (bois, villages, ravins, marais…) : multiplicateur de vitesse du type de terrain, le plus pénalisant l'emporte.
 * - Routes et chemins : vitesse sur route × coefficient du type de ligne.
 * - Obstacles linéaires (Psel, ruisseaux, remblai, fossé antichar) : franchissement interdit ou temps ajouté selon la classe,
 *   sauf aux ponts, gués, ponts flottants et passages à niveau de la ligne.
 * Pure et déterministe : rasterisation exacte (balayage par rangées, traversée de cellules), sans trigonométrie.
 */
import type { MobilityClass, TerrainData, TerrainFeature, Vec2 } from "../../schema";
import { dhypot } from "../core/dmath";

export interface MarchRates { road: number; offroad: number }

export interface CostGrid {
  mobility: MobilityClass;
  cell: number;
  cols: number;
  rows: number;
  minX: number;
  minY: number;
  /** Minutes pour traverser une cellule ; rangée 0 au sud, colonne 0 à l'ouest. */
  minutes: Float32Array;
  /** Coût de la cellule la plus rapide (heuristique de la recherche de chemin). */
  minMinutes: number;
}

type Line = Extract<TerrainFeature, { kind: "line" }>;
type Area = Extract<TerrainFeature, { kind: "area" }>;
type Crossing = Extract<TerrainFeature, { kind: "crossing" }>;

/**
 * Effet d'un point de franchissement sur l'obstacle de sa ligne (design) : rayon dégagé autour du point et temps ajouté.
 * Les ponts et passages à niveau suppriment l'obstacle ; un gué le laisse passer lentement.
 */
export const CROSSING_EFFECT: Record<Crossing["type"], { radius_m: number; minutes: Partial<Record<MobilityClass, number>> & { default: number } }> = {
  bridge: { radius_m: 90, minutes: { default: 0 } },
  pontoon: { radius_m: 90, minutes: { default: 2 } },
  levelCrossing: { radius_m: 90, minutes: { default: 0 } },
  ford: { radius_m: 90, minutes: { default: 10, wheeled: 20, towed: 20, foot: 5 } },
};

/** Cellules traversées par un segment (traversée exacte, toutes les cellules touchées : pas de fuite en diagonale). */
export function traverseSegment(g: Pick<CostGrid, "cell" | "cols" | "rows" | "minX" | "minY">, a: Vec2, b: Vec2, visit: (idx: number) => void): void {
  const ax = (a.x - g.minX) / g.cell;
  const ay = (a.y - g.minY) / g.cell;
  const bx = (b.x - g.minX) / g.cell;
  const by = (b.y - g.minY) / g.cell;
  let cx = Math.floor(ax);
  let cy = Math.floor(ay);
  const ex = Math.floor(bx);
  const ey = Math.floor(by);
  const dx = bx - ax;
  const dy = by - ay;
  const sx = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const sy = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const tdx = sx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tdy = sy !== 0 ? Math.abs(1 / dy) : Infinity;
  let tmx = sx > 0 ? (cx + 1 - ax) * tdx : sx < 0 ? (ax - cx) * tdx : Infinity;
  let tmy = sy > 0 ? (cy + 1 - ay) * tdy : sy < 0 ? (ay - cy) * tdy : Infinity;
  const put = (): void => { if (cx >= 0 && cy >= 0 && cx < g.cols && cy < g.rows) visit(cy * g.cols + cx); };
  put();
  let guard = Math.abs(ex - cx) + Math.abs(ey - cy) + 2;
  while ((cx !== ex || cy !== ey) && guard-- > 0) {
    if (tmx < tmy) { cx += sx; tmx += tdx; }
    else if (tmy < tmx) { cy += sy; tmy += tdy; }
    else {
      // Passage exact par un coin : on marque les deux voisines (ligne étanche).
      cx += sx; put(); cx -= sx;
      cy += sy; put();
      cx += sx; tmx += tdx; tmy += tdy;
    }
    put();
  }
}

/** Cellules dont le centre est dans le polygone (anneau extérieur moins les trous), par balayage de rangées. */
export function rasterizePolygon(g: Pick<CostGrid, "cell" | "cols" | "rows" | "minX" | "minY">, rings: readonly (readonly Vec2[])[], visit: (idx: number) => void): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of rings[0] ?? []) { if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
  const r0 = Math.max(0, Math.floor((minY - g.minY) / g.cell - 0.5));
  const r1 = Math.min(g.rows - 1, Math.ceil((maxY - g.minY) / g.cell - 0.5));
  const xs: number[] = [];
  for (let r = r0; r <= r1; r++) {
    const yc = g.minY + (r + 0.5) * g.cell;
    xs.length = 0;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const p = ring[i]!;
        const q = ring[j]!;
        if ((p.y > yc) !== (q.y > yc)) xs.push(p.x + ((yc - p.y) * (q.x - p.x)) / (q.y - p.y));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil((xs[k]! - g.minX) / g.cell - 0.5));
      const c1 = Math.min(g.cols - 1, Math.floor((xs[k + 1]! - g.minX) / g.cell - 0.5));
      for (let c = c0; c <= c1; c++) visit(r * g.cols + c);
    }
  }
}

export function cellOf(g: Pick<CostGrid, "cell" | "cols" | "rows" | "minX" | "minY">, p: Vec2): number {
  const c = Math.min(g.cols - 1, Math.max(0, Math.floor((p.x - g.minX) / g.cell)));
  const r = Math.min(g.rows - 1, Math.max(0, Math.floor((p.y - g.minY) / g.cell)));
  return r * g.cols + c;
}

export function cellCenter(g: Pick<CostGrid, "cell" | "cols" | "minX" | "minY">, idx: number): Vec2 {
  const c = idx % g.cols;
  const r = (idx - c) / g.cols;
  return { x: g.minX + (c + 0.5) * g.cell, y: g.minY + (r + 0.5) * g.cell };
}

/** Construit la grille de coût d'une classe de mobilité. */
export function buildCostGrid(terrain: Pick<TerrainData, "bounds" | "types" | "defaultArea" | "features">, mobility: MobilityClass, rates: MarchRates, cell: number): CostGrid {
  const b = terrain.bounds;
  const cols = Math.ceil((b.maxX - b.minX) / cell);
  const rows = Math.ceil((b.maxY - b.minY) / cell);
  const g = { cell, cols, rows, minX: b.minX, minY: b.minY };
  const n = cols * rows;
  const areaType = new Map(terrain.types.areas.map((a) => [a.id, a] as const));
  const lineType = new Map(terrain.types.lines.map((l) => [l.id, l] as const));
  const toMin = (kmh: number): number => (kmh > 0 ? (cell / 1000 / kmh) * 60 : Infinity);

  // 1. Zones : multiplicateur de vitesse, le plus pénalisant l'emporte.
  const mult = new Float32Array(n).fill(areaType.get(terrain.defaultArea)?.speed[mobility] ?? 1);
  const features = [...terrain.features].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  for (const f of features) {
    if (f.kind !== "area") continue;
    const k = areaType.get((f as Area).type)?.speed[mobility];
    if (k === undefined) continue;
    rasterizePolygon(g, (f as Area).geometry, (i) => { if (k < mult[i]!) mult[i] = k; });
  }
  const minutes = new Float32Array(n);
  for (let i = 0; i < n; i++) minutes[i] = toMin(rates.offroad * mult[i]!);

  // 2. Routes et chemins : la vitesse sur route l'emporte si elle est meilleure.
  for (const f of features) {
    if (f.kind !== "line") continue;
    const along = lineType.get((f as Line).type)?.along?.[mobility];
    if (along === undefined) continue;
    const m = toMin(rates.road * along);
    const pts = (f as Line).geometry;
    for (let i = 1; i < pts.length; i++) traverseSegment(g, pts[i - 1]!, pts[i]!, (idx) => { if (m < minutes[idx]!) minutes[idx] = m; });
  }

  // 3. Obstacles linéaires, dégagés aux points de franchissement de la ligne.
  const crossings = features.filter((f): f is Crossing => f.kind === "crossing");
  for (const f of features) {
    if (f.kind !== "line") continue;
    const rule = lineType.get((f as Line).type)?.crossing?.[mobility];
    if (!rule || (rule.allowed && rule.time_min === 0)) continue;
    const cells = new Set<number>();
    const pts = (f as Line).geometry;
    for (let i = 1; i < pts.length; i++) traverseSegment(g, pts[i - 1]!, pts[i]!, (idx) => cells.add(idx));
    const mine = crossings.filter((c) => c.lineId === f.id);
    for (const idx of [...cells].sort((x, y) => x - y)) {
      const p = cellCenter(g, idx);
      const cr = mine.find((c) => dhypot(c.pos.x - p.x, c.pos.y - p.y) <= CROSSING_EFFECT[c.type].radius_m);
      if (cr) {
        const eff = CROSSING_EFFECT[cr.type].minutes;
        minutes[idx] = minutes[idx]! + (eff[mobility] ?? eff.default);
      } else if (!rule.allowed) minutes[idx] = Infinity;
      else minutes[idx] = minutes[idx]! + rule.time_min;
    }
  }
  let minMinutes = Infinity;
  for (let i = 0; i < n; i++) if (minutes[i]! < minMinutes) minMinutes = minutes[i]!;
  return { mobility, ...g, minutes, minMinutes };
}

/** Dissimulation (0..1) par case : la plus forte des zones qui la couvrent (types de terrain, design). */
export function coverGrid(terrain: Pick<TerrainData, "bounds" | "types" | "defaultArea" | "features">, cell: number): { cell: number; cols: number; rows: number; minX: number; minY: number; data: Float32Array } {
  const b = terrain.bounds;
  const cols = Math.ceil((b.maxX - b.minX) / cell);
  const rows = Math.ceil((b.maxY - b.minY) / cell);
  const g = { cell, cols, rows, minX: b.minX, minY: b.minY };
  const areaType = new Map(terrain.types.areas.map((a) => [a.id, a] as const));
  const data = new Float32Array(cols * rows).fill(areaType.get(terrain.defaultArea)?.concealment ?? 0);
  for (const f of [...terrain.features].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))) {
    if (f.kind !== "area") continue;
    const c = areaType.get((f as Area).type)?.concealment;
    if (c === undefined) continue;
    rasterizePolygon(g, (f as Area).geometry, (i) => { if (c > data[i]!) data[i] = c; });
  }
  return { ...g, data };
}
