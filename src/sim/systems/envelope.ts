/**
 * Enveloppe d'une formation (partie C §5.3) : contour souple qui englobe tous ses éléments, même dispersés.
 * Enveloppe convexe des positions (et des extrémités de front) des éléments, élargie d'un rayon avec des coins arrondis.
 * Un élément très éloigné n'agrandit pas l'enveloppe : il y est relié par un trait.
 * Pur et déterministe (dmath).
 */
import type { UnitState, Vec2 } from "../../schema";
import { dcos, datan2, dsin, TWO_PI } from "../core/dmath";
import { convexHull, closestPointOnSegment, dist, pointInRing, type Ring } from "../core/geom";
import type { UnitView } from "../scenario/unitViews";

export interface Envelope {
  id: string;
  /** Contour fermé (sens trigonométrique), en mètres. */
  ring: Ring;
  /** Éléments éloignés, reliés à l'enveloppe par un trait. */
  outliers: { id: string; pos: Vec2; anchor: Vec2 }[];
}

export interface EnvelopeOptions {
  /** Élargissement autour des éléments (m). */
  buffer_m: number;
  /** Un élément est éloigné au-delà de max(minOutlier_m, outlierFactor × distance médiane au centre). */
  outlierFactor?: number;
  minOutlier_m?: number;
}

/** Paramètres de design par défaut. */
export const ENVELOPE_DEFAULTS = { outlierFactor: 3, minOutlier_m: 3000 };

const ARC_STEP = TWO_PI / 28;

/** Élargit un polygone convexe (sens trigonométrique) de r mètres, coins arrondis. Accepte 1 ou 2 points. */
export function bufferConvex(hull: readonly Vec2[], r: number): Ring {
  const n = hull.length;
  if (n === 0) return [];
  if (n === 1) {
    const c = hull[0]!;
    const out: Ring = [];
    for (let a = 0; a < TWO_PI - 1e-9; a += ARC_STEP) out.push({ x: c.x + r * dcos(a), y: c.y + r * dsin(a) });
    return out;
  }
  const out: Ring = [];
  for (let i = 0; i < n; i++) {
    const prev = hull[(i - 1 + n) % n]!;
    const v = hull[i]!;
    const next = hull[(i + 1) % n]!;
    // Normales extérieures (polygone dans le sens trigonométrique : à droite de chaque arête).
    const a0 = datan2(-(v.x - prev.x), v.y - prev.y);
    let a1 = datan2(-(next.x - v.x), next.y - v.y);
    while (a1 < a0) a1 += TWO_PI;
    if (a1 - a0 > TWO_PI - 1e-9) a1 -= TWO_PI;
    out.push({ x: v.x + r * dcos(a0), y: v.y + r * dsin(a0) });
    for (let a = a0 + ARC_STEP; a < a1 - 1e-9; a += ARC_STEP) out.push({ x: v.x + r * dcos(a), y: v.y + r * dsin(a) });
    out.push({ x: v.x + r * dcos(a1), y: v.y + r * dsin(a1) });
  }
  return out;
}

function dedupe(points: readonly Vec2[]): Vec2[] {
  const seen = new Set<string>();
  const out: Vec2[] = [];
  for (const p of points) {
    const k = `${p.x}|${p.y}`;
    if (!seen.has(k)) { seen.add(k); out.push(p); }
  }
  return out;
}

/** Point du contour le plus proche de p. */
export function nearestOnRing(p: Vec2, ring: Ring): Vec2 {
  let best = ring[0]!;
  let bd = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const q = closestPointOnSegment(p, ring[i]!, ring[(i + 1) % ring.length]!);
    const d = dist(p, q);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

/**
 * Enveloppe d'une formation à partir des positions de ses éléments (et de leurs fronts s'ils en ont).
 * `center` : position de la formation (son QG), qui sert de référence pour repérer les éléments éloignés.
 */
export function formationEnvelope(view: UnitView, states: Readonly<Record<string, UnitState>>, opts: EnvelopeOptions): Envelope {
  const factor = opts.outlierFactor ?? ENVELOPE_DEFAULTS.outlierFactor;
  const minOut = opts.minOutlier_m ?? ENVELOPE_DEFAULTS.minOutlier_m;
  const items = view.leaves
    .map((id) => ({ id, s: states[id] }))
    .filter((x): x is { id: string; s: UnitState } => !!x.s?.pos)
    .map(({ id, s }) => ({ id, pos: s.pos!, extra: s.front?.line ?? [] }));
  const center = view.pos;
  const d = items.map((it) => dist(it.pos, center)).sort((a, b) => a - b);
  const median = d.length ? d[Math.floor((d.length - 1) / 2)]! : 0;
  const limit = Math.max(minOut, factor * median);
  let core = items.filter((it) => dist(it.pos, center) <= limit);
  if (core.length === 0) core = items;
  const coreIds = new Set(core.map((c) => c.id));
  const pts = dedupe(core.flatMap((it) => [it.pos, ...it.extra]));
  const ring = bufferConvex(convexHull(pts.length ? pts : [center]), opts.buffer_m);
  const outliers = items
    .filter((it) => !coreIds.has(it.id))
    .map((it) => ({ id: it.id, pos: it.pos, anchor: nearestOnRing(it.pos, ring) }));
  return { id: view.def.id, ring, outliers };
}

export function envelopeContains(env: Envelope, p: Vec2): boolean {
  return env.ring.length > 2 && pointInRing(p, env.ring);
}

