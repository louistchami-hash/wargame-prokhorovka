/**
 * Recherche de chemin sur la grille de coût (CONCEPTION §4) : A* à 8 voisins sans couper les coins, puis lissage par
 * raccourcis en ligne droite quand ils ne coûtent pas plus cher (chemins à angle libre, pas d'escalier visible).
 * Coût = temps de parcours (minutes). Pure et déterministe : égalités départagées par l'indice de cellule.
 */
import type { Vec2 } from "../../schema";
import { dhypot } from "../core/dmath";
import { cellCenter, cellOf, traverseSegment, type CostGrid } from "./costGrid";

const SQRT2 = 1.4142135623730951;

/** Tas binaire minimal sur (f, indice). */
class Heap {
  private f: number[] = [];
  private id: number[] = [];
  get size(): number { return this.id.length; }
  push(f: number, id: number): void {
    const fa = this.f;
    const ia = this.id;
    let i = ia.length;
    fa.push(f); ia.push(id);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (fa[p]! < f || (fa[p] === f && ia[p]! < id)) break;
      fa[i] = fa[p]!; ia[i] = ia[p]!;
      i = p;
    }
    fa[i] = f; ia[i] = id;
  }
  pop(): number {
    const fa = this.f;
    const ia = this.id;
    const top = ia[0]!;
    const lf = fa.pop()!;
    const li = ia.pop()!;
    const n = ia.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        let c = l;
        if (r < n && (fa[r]! < fa[l]! || (fa[r] === fa[l] && ia[r]! < ia[l]!))) c = r;
        if (fa[c]! > lf || (fa[c] === lf && ia[c]! > li)) break;
        fa[i] = fa[c]!; ia[i] = ia[c]!;
        i = c;
      }
      fa[i] = lf; ia[i] = li;
    }
    return top;
  }
}

/** Cellule franchissable la plus proche (anneaux croissants), ou -1. */
export function nearestPassable(g: CostGrid, idx: number, maxRing = 40): number {
  if (Number.isFinite(g.minutes[idx]!)) return idx;
  const c0 = idx % g.cols;
  const r0 = (idx - c0) / g.cols;
  for (let k = 1; k <= maxRing; k++) {
    let best = -1;
    let bd = Infinity;
    for (let dr = -k; dr <= k; dr++) {
      for (let dc = -k; dc <= k; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== k) continue;
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= g.rows || c >= g.cols) continue;
        const j = r * g.cols + c;
        if (!Number.isFinite(g.minutes[j]!)) continue;
        const d = dr * dr + dc * dc;
        if (d < bd || (d === bd && j < best)) { bd = d; best = j; }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

/** Temps (minutes) pour parcourir le segment en ligne droite ; Infinity s'il touche une cellule infranchissable. */
export function segmentMinutes(g: CostGrid, a: Vec2, b: Vec2): number {
  const len = dhypot(b.x - a.x, b.y - a.y);
  if (len === 0) return 0;
  let total = 0;
  let count = 0;
  let blocked = false;
  traverseSegment(g, a, b, (i) => {
    const m = g.minutes[i]!;
    if (!Number.isFinite(m)) blocked = true;
    total += m;
    count++;
  });
  if (blocked) return Infinity;
  // Moyenne des cellules traversées × longueur en cellules.
  return (total / count) * (len / g.cell);
}

export interface PathResult {
  /** Polyligne en mètres, du départ à l'arrivée (arrivée déplacée sur la cellule franchissable la plus proche si besoin). */
  path: Vec2[];
  /** Temps estimé (minutes). */
  minutes: number;
  /** Cellules développées (mesure de coût). */
  expanded: number;
}

/** Chemin le plus rapide de `from` à `to`, ou null s'il n'existe pas. `maxExpanded` borne le travail. */
export function findPath(g: CostGrid, from: Vec2, to: Vec2, maxExpanded = 400_000): PathResult | null {
  const s = nearestPassable(g, cellOf(g, from));
  const t = nearestPassable(g, cellOf(g, to));
  if (s < 0 || t < 0) return null;
  const n = g.cols * g.rows;
  const gScore = new Float64Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const tc = t % g.cols;
  const tr = (t - tc) / g.cols;
  const h = (i: number): number => {
    const c = i % g.cols;
    const r = (i - c) / g.cols;
    const dx = Math.abs(c - tc);
    const dy = Math.abs(r - tr);
    return (Math.max(dx, dy) + (SQRT2 - 1) * Math.min(dx, dy)) * g.minMinutes;
  };
  const heap = new Heap();
  gScore[s] = 0;
  heap.push(h(s), s);
  let expanded = 0;
  const m = g.minutes;
  const cols = g.cols;
  while (heap.size > 0) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    if (cur === t) break;
    closed[cur] = 1;
    if (++expanded > maxExpanded) return null;
    const c = cur % cols;
    const r = (cur - c) / cols;
    const mc = m[cur]!;
    for (let dr = -1; dr <= 1; dr++) {
      const rr = r + dr;
      if (rr < 0 || rr >= g.rows) continue;
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const cc = c + dc;
        if (cc < 0 || cc >= cols) continue;
        const nb = rr * cols + cc;
        if (closed[nb]) continue;
        const mn = m[nb]!;
        if (!Number.isFinite(mn)) continue;
        let step = (mc + mn) / 2;
        if (dr !== 0 && dc !== 0) {
          // Pas de coin coupé : les deux voisines orthogonales doivent être franchissables.
          if (!Number.isFinite(m[r * cols + cc]!) || !Number.isFinite(m[rr * cols + c]!)) continue;
          step *= SQRT2;
        }
        const ng = gScore[cur]! + step;
        if (ng < gScore[nb]!) {
          gScore[nb] = ng;
          came[nb] = cur;
          heap.push(ng + h(nb), nb);
        }
      }
    }
  }
  if (!Number.isFinite(gScore[t]!)) return null;
  const cells: number[] = [];
  for (let i = t; i !== -1; i = came[i]!) cells.push(i);
  cells.reverse();
  const raw: Vec2[] = cells.map((i) => cellCenter(g, i));
  raw[0] = { x: from.x, y: from.y };
  const end = t === cellOf(g, to) ? { x: to.x, y: to.y } : raw[raw.length - 1]!;
  if (raw.length > 1) raw[raw.length - 1] = end; else raw.push(end);
  return { path: smoothPath(g, raw), minutes: gScore[t]!, expanded };
}

/**
 * Raccourcis gloutons (chemin « à angle libre », sans escalier) : on relie un point au plus lointain suivant dont la ligne
 * droite est franchissable et ne coûte pas plus de 6 % de plus que le chemin de la grille (design).
 */
export function smoothPath(g: CostGrid, pts: readonly Vec2[]): Vec2[] {
  if (pts.length <= 2) return [...pts];
  // Coût cumulé le long du chemin brut.
  const acc: number[] = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1]! + segmentMinutes(g, pts[i - 1]!, pts[i]!));
  const out: Vec2[] = [pts[0]!];
  let i = 0;
  while (i < pts.length - 1) {
    let best = i + 1;
    // Recherche du plus lointain raccourci acceptable (on s'arrête après quelques échecs consécutifs).
    let fails = 0;
    for (let j = i + 2; j < pts.length && fails < 80; j++) {
      const direct = segmentMinutes(g, pts[i]!, pts[j]!);
      if (direct <= (acc[j]! - acc[i]!) * 1.06 + 1e-9) { best = j; fails = 0; } else fails++;
    }
    out.push(pts[best]!);
    i = best;
  }
  return out;
}
