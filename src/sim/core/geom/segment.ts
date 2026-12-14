import { cross, dist2, dot, sub, type Vec2 } from "./vec";

/** Paramètre t ∈ [0,1] du point de [a,b] le plus proche de p. */
export function closestParamOnSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 === 0) return 0;
  const t = dot(sub(p, a), ab) / l2;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const t = closestParamOnSegment(p, a, b);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function distPointSegment(p: Vec2, a: Vec2, b: Vec2): number {
  return Math.sqrt(dist2(p, closestPointOnSegment(p, a, b)));
}

/** Orientation de (a, b, c) : 1 = à gauche (trigonométrique), -1 = à droite, 0 = alignés. */
export function orient(a: Vec2, b: Vec2, c: Vec2): number {
  const v = cross(sub(b, a), sub(c, a));
  return v > 0 ? 1 : v < 0 ? -1 : 0;
}

/**
 * Intersection des segments [p1,p2] et [q1,q2].
 * Renvoie le point et les paramètres (t sur p, u sur q), ou null. Segments colinéaires : null.
 */
export function segmentIntersection(
  p1: Vec2, p2: Vec2, q1: Vec2, q2: Vec2,
): { point: Vec2; t: number; u: number } | null {
  const r = sub(p2, p1);
  const s = sub(q2, q1);
  const denom = cross(r, s);
  if (denom === 0) return null;
  const qp = sub(q1, p1);
  const t = cross(qp, s) / denom;
  const u = cross(qp, r) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { point: { x: p1.x + r.x * t, y: p1.y + r.y * t }, t, u };
}

export function segmentsIntersect(p1: Vec2, p2: Vec2, q1: Vec2, q2: Vec2): boolean {
  return segmentIntersection(p1, p2, q1, q2) !== null;
}
