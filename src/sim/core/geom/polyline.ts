import { closestParamOnSegment, distPointSegment, segmentIntersection } from "./segment";
import { dist, type Vec2 } from "./vec";

export type Polyline = Vec2[];

export function polylineLength(pl: Polyline): number {
  let l = 0;
  for (let i = 1; i < pl.length; i++) l += dist(pl[i - 1]!, pl[i]!);
  return l;
}

/** Point situé à la distance d (m) le long de la polyligne (borné aux extrémités). */
export function pointAlong(pl: Polyline, d: number): Vec2 {
  if (pl.length === 0) throw new Error("pointAlong: polyligne vide");
  if (d <= 0) return { ...pl[0]! };
  let acc = 0;
  for (let i = 1; i < pl.length; i++) {
    const a = pl[i - 1]!;
    const b = pl[i]!;
    const l = dist(a, b);
    if (acc + l >= d && l > 0) {
      const t = (d - acc) / l;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    acc += l;
  }
  return { ...pl[pl.length - 1]! };
}

/** Rééchantillonne en n points (n ≥ 2) régulièrement espacés. */
export function resample(pl: Polyline, n: number): Polyline {
  if (n < 2) throw new Error("resample: n ≥ 2");
  const L = polylineLength(pl);
  const out: Polyline = [];
  for (let i = 0; i < n; i++) out.push(pointAlong(pl, (L * i) / (n - 1)));
  return out;
}

/** Sous-polyligne entre les distances d0 et d1 le long de pl. */
export function slice(pl: Polyline, d0: number, d1: number): Polyline {
  const out: Polyline = [pointAlong(pl, d0)];
  let acc = 0;
  for (let i = 1; i < pl.length; i++) {
    acc += dist(pl[i - 1]!, pl[i]!);
    if (acc > d0 && acc < d1) out.push({ ...pl[i]! });
  }
  out.push(pointAlong(pl, d1));
  return out;
}

/** Distance minimale d'un point à la polyligne. */
export function distPointPolyline(p: Vec2, pl: Polyline): number {
  if (pl.length === 1) return dist(p, pl[0]!);
  let best = Infinity;
  for (let i = 1; i < pl.length; i++) {
    const d = distPointSegment(p, pl[i - 1]!, pl[i]!);
    if (d < best) best = d;
  }
  return best;
}

/** Projection d'un point sur la polyligne : distance curviligne et point projeté. */
export function projectOnPolyline(p: Vec2, pl: Polyline): { along: number; point: Vec2; dist: number } {
  let best = { along: 0, point: { ...pl[0]! }, dist: Infinity };
  let acc = 0;
  for (let i = 1; i < pl.length; i++) {
    const a = pl[i - 1]!;
    const b = pl[i]!;
    const l = dist(a, b);
    const t = closestParamOnSegment(p, a, b);
    const q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    const d = dist(p, q);
    if (d < best.dist) best = { along: acc + l * t, point: q, dist: d };
    acc += l;
  }
  return best;
}

/** Vrai si le segment [a,b] coupe la polyligne. */
export function segmentCrossesPolyline(a: Vec2, b: Vec2, pl: Polyline): boolean {
  for (let i = 1; i < pl.length; i++) {
    if (segmentIntersection(a, b, pl[i - 1]!, pl[i]!)) return true;
  }
  return false;
}

/** Simplification de Douglas-Peucker (tolérance en mètres). */
export function simplify(pl: Polyline, tol: number): Polyline {
  if (pl.length <= 2) return pl.map((p) => ({ ...p }));
  const keep = new Uint8Array(pl.length);
  keep[0] = 1;
  keep[pl.length - 1] = 1;
  const stack: [number, number][] = [[0, pl.length - 1]];
  while (stack.length > 0) {
    const [i0, i1] = stack.pop()!;
    let maxD = -1;
    let idx = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const d = distPointSegment(pl[i]!, pl[i0]!, pl[i1]!);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (idx >= 0 && maxD > tol) {
      keep[idx] = 1;
      stack.push([i0, idx], [idx, i1]);
    }
  }
  return pl.filter((_, i) => keep[i] === 1).map((p) => ({ ...p }));
}
