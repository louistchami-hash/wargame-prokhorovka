import { distPointSegment } from "./segment";
import type { Vec2 } from "./vec";

/** Anneau extérieur suivi des trous éventuels. Les anneaux ne répètent pas le premier point. */
export type Ring = Vec2[];
export type Polygon = Ring[];

export interface BBox { minX: number; minY: number; maxX: number; maxY: number }

/** Aire signée d'un anneau (> 0 si sens trigonométrique). */
export function ringSignedArea(r: Ring): number {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    s += (r[j]!.x * r[i]!.y) - (r[i]!.x * r[j]!.y);
  }
  return s / 2;
}

export function polygonArea(p: Polygon): number {
  let a = 0;
  p.forEach((r, i) => {
    const ra = Math.abs(ringSignedArea(r));
    a += i === 0 ? ra : -ra;
  });
  return a;
}

/** Point dans un anneau (règle pair-impair). Les points sur le bord sont considérés comme dedans. */
export function pointInRing(p: Vec2, r: Ring): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i]!;
    const b = r[j]!;
    if (distPointSegment(p, a, b) === 0) return true;
    if ((a.y > p.y) !== (b.y > p.y)) {
      const xi = a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y);
      if (p.x < xi) inside = !inside;
    }
  }
  return inside;
}

export function pointInPolygon(p: Vec2, poly: Polygon): boolean {
  if (poly.length === 0 || !pointInRing(p, poly[0]!)) return false;
  for (let i = 1; i < poly.length; i++) if (pointInRing(p, poly[i]!) && !onRingBoundary(p, poly[i]!)) return false;
  return true;
}

function onRingBoundary(p: Vec2, r: Ring): boolean {
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (distPointSegment(p, r[i]!, r[j]!) === 0) return true;
  return false;
}

export function ringCentroid(r: Ring): Vec2 {
  let cx = 0;
  let cy = 0;
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const f = r[j]!.x * r[i]!.y - r[i]!.x * r[j]!.y;
    cx += (r[j]!.x + r[i]!.x) * f;
    cy += (r[j]!.y + r[i]!.y) * f;
    a += f;
  }
  if (a === 0) {
    // Anneau dégénéré : moyenne des sommets.
    const n = r.length;
    return { x: r.reduce((s, p) => s + p.x, 0) / n, y: r.reduce((s, p) => s + p.y, 0) / n };
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

export function bboxOfPoints(pts: readonly Vec2[]): BBox {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export function bboxIntersects(a: BBox, b: BBox): boolean {
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}

/** Enveloppe convexe (chaîne monotone d'Andrew), sens trigonométrique, sans points colinéaires. */
export function convexHull(points: readonly Vec2[]): Ring {
  const pts = points
    .map((p) => ({ x: p.x, y: p.y }))
    .sort((a, b) => (a.x - b.x) || (a.y - b.y));
  if (pts.length <= 2) return pts;
  const cross = (o: Vec2, a: Vec2, b: Vec2): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Vec2[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}
