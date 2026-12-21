/**
 * Mouvement en formation (demande du 2026-12-21, avant le jalon 5). Un ordre donné à une formation : le QG attribue à
 * chaque élément une PLACE dans un dispositif adapté à l'ordre (colonne pour une marche ou pour gagner une zone, coin et
 * deux échelons pour une attaque) ; toute la formation suit UN itinéraire commun, chacun avec son décalage :
 * - `u` : décalage latéral (m, à droite de la marche) ; `v` : décalage longitudinal (m, ≤ 0 : en arrière de la tête) ;
 * - la progression est synchronisée (cohésion) : un élément n'avance pas de plus de `tol` mètres au-delà de sa place par
 *   rapport au plus lent de la formation (voir stepSandbox) ;
 * - les obstacles de l'itinéraire décalé (rivière, ravin infranchissable pour la classe) sont contournés par un chemin
 *   local calculé par le QG.
 * Pur et déterministe.
 */
import type { Polyline, UnitState, Vec2 } from "../../schema";
import { dist, normalize, pointAlong, polylineLength, projectOnPolyline, sub } from "../core/geom";
import { findPath, segmentMinutes } from "../systems/pathfind";
import type { SimContext } from "./context";

/** Tolérance de cohésion (m, design) : avance maximale d'un élément sur sa place dans le dispositif. */
export const COHESION_TOL_M = 150;
/** Espacement des éléments (m, design) : colonne, ligne d'attaque, déploiement. */
export const SPACING = { twin: 220, column: 400, line: 500, deploy: 450, echelon2: 1300, reserve: 2600, rear: 3400 } as const;

/** Synchronisation d'un élément dans sa formation (portée par sa tâche). */
export interface FormationSync {
  /** Formation et ordre (clé de groupe). */
  key: string;
  /** Place longitudinale dans le dispositif (m, ≤ 0). */
  v: number;
  /** Longueur du trajet avant l'entrée sur l'itinéraire, moins l'abscisse d'entrée (progression = parcouru − base). */
  base: number;
  /** Longueur du trajet pour rejoindre l'itinéraire (m) : tant qu'il le rejoint, l'élément n'est pas attendu. */
  join: number;
}

/** Retard (m, design) au-delà duquel un élément n'est plus attendu par le gros de la formation : il rattrape. */
export const STRAGGLER_M = 1200;

/** Polyligne ouverte lissée (Chaikin, extrémités conservées). */
export function chaikinOpen(pts: Polyline, iterations = 2): Vec2[] {
  let cur: Vec2[] = pts.map((p) => ({ x: p.x, y: p.y }));
  for (let k = 0; k < iterations && cur.length > 2; k++) {
    const out: Vec2[] = [cur[0]!];
    for (let i = 0; i < cur.length - 1; i++) {
      const a = cur[i]!, b = cur[i + 1]!;
      out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    out.push(cur[cur.length - 1]!);
    cur = out;
  }
  return cur;
}

/** Rééchantillonnage tous les `step` mètres (extrémités comprises). */
export function resampleStep(pts: Polyline, step: number): Vec2[] {
  const L = polylineLength(pts);
  if (L < 1e-6) return [{ ...pts[0]! }];
  const n = Math.max(1, Math.round(L / step));
  const out: Vec2[] = [];
  for (let i = 0; i <= n; i++) out.push(pointAlong(pts, (L * i) / n));
  return out;
}

/** Itinéraire commun lissé (sans escalier) et rééchantillonné. */
export function smoothRoute(pts: Polyline): Vec2[] {
  if (pts.length < 2) return pts.map((p) => ({ ...p }));
  return resampleStep(chaikinOpen(pts, 3), 100);
}

/** Polyligne décalée latéralement de `u` mètres (à droite du sens de marche). */
export function offsetRoute(pts: Polyline, u: number): Vec2[] {
  if (u === 0 || pts.length < 2) return pts.map((p) => ({ ...p }));
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!;
    const t = normalize(sub(b, a));
    // Normale à droite du sens de marche (y vers le nord) : (t.y, −t.x).
    return { x: p.x + t.y * u, y: p.y - t.x * u };
  });
}

/** Direction de marche (vecteur unitaire) à l'abscisse `s` de l'itinéraire. */
export function tangentAt(pts: Polyline, s: number): Vec2 {
  const L = polylineLength(pts);
  const c = Math.max(0, Math.min(L, s));
  return normalize(sub(pointAlong(pts, Math.min(L, c + 60)), pointAlong(pts, Math.max(0, c - 60))));
}

/** Point du dispositif : abscisse `s` sur l'itinéraire, décalage latéral `u`. */
export function slotPoint(pts: Polyline, s: number, u: number): Vec2 {
  const L = polylineLength(pts);
  const p = pointAlong(pts, Math.max(0, Math.min(L, s)));
  const t = tangentAt(pts, s);
  // Au-delà du bout de l'itinéraire, on prolonge en ligne droite (places des seconds échelons, toujours en arrière).
  const extra = s < 0 ? s : s > L ? s - L : 0;
  return { x: p.x + t.x * extra + t.y * u, y: p.y + t.y * extra - t.x * u };
}

/**
 * Chemin d'un élément sur son itinéraire décalé : il le rejoint au point le plus proche (jamais en arrière de sa position
 * de plus de 300 m), le suit en contournant les tronçons infranchissables pour sa classe, puis gagne sa place finale.
 * Renvoie aussi la `base` de synchronisation et le temps estimé.
 */
export function memberPath(
  ctx: SimContext, units: Readonly<Record<string, UnitState>>, id: string, route: Polyline, final: Vec2,
): { path: Vec2[]; minutes: number; base: number; join: number } | null {
  const s = units[id];
  if (!s?.pos) return null;
  const g = ctx.grid(ctx.mobilityOf(id, s));
  const L = polylineLength(route);
  const entry = L > 0 ? projectOnPolyline(s.pos, route).along : 0;
  const pts: Vec2[] = [];
  let minutes = 0;
  // 1. Rejoindre l'itinéraire.
  const e0 = pointAlong(route, entry);
  const j = findPath(g, s.pos, e0) ?? findPath(ctx.grid("foot"), s.pos, e0);
  if (!j) return null;
  pts.push(...j.path.slice(1));
  minutes += j.minutes;
  const joinLen = polylineLength([s.pos, ...j.path.slice(1)]);
  // 2. Suivre l'itinéraire depuis le point d'entrée ; tronçon bloqué → détour local jusqu'au prochain point accessible.
  const ahead = route.filter((_, i) => i > 0 && projectOnPolyline(route[i]!, route).along > entry + 1);
  let from = pts.length ? pts[pts.length - 1]! : s.pos;
  for (let i = 0; i < ahead.length; i++) {
    const p = ahead[i]!;
    const m = segmentMinutes(g, from, p);
    if (Number.isFinite(m)) { pts.push(p); minutes += m; from = p; continue; }
    // Prochain sommet d'où l'itinéraire repart franchissable.
    let k = i;
    while (k < ahead.length - 1 && !Number.isFinite(g.minutes[cellIdx(g, ahead[k]!)]!)) k++;
    const d = findPath(g, from, ahead[k]!) ?? findPath(ctx.grid("foot"), from, ahead[k]!);
    if (!d) break;
    pts.push(...d.path.slice(1));
    minutes += d.minutes;
    from = d.path[d.path.length - 1]!;
    i = k;
  }
  // 3. Gagner sa place.
  if (dist(from, final) > 1) {
    const f = findPath(g, from, final) ?? findPath(ctx.grid("foot"), from, final);
    if (f) { pts.push(...f.path.slice(1)); minutes += f.minutes; }
  }
  return { path: dedupe(pts), minutes, base: joinLen - entry, join: joinLen };
}

function cellIdx(g: { cell: number; cols: number; rows: number; minX: number; minY: number }, p: Vec2): number {
  const c = Math.max(0, Math.min(g.cols - 1, Math.floor((p.x - g.minX) / g.cell)));
  const r = Math.max(0, Math.min(g.rows - 1, Math.floor((p.y - g.minY) / g.cell)));
  return r * g.cols + c;
}

function dedupe(pts: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of pts) if (!out.length || dist(out[out.length - 1]!, p) > 0.5) out.push(p);
  return out;
}

/** Places en bloc autour d'un point (rangées de `perRow`, espacées de `gap`), la première rangée devant. */
export function blockSlots(n: number, perRow: number, gap: number): { u: number; v: number }[] {
  const out: { u: number; v: number }[] = [];
  for (let k = 0; k < n; k++) {
    const row = Math.floor(k / perRow);
    const inRow = Math.min(perRow, n - row * perRow);
    const col = k - row * perRow;
    out.push({ u: (col - (inRow - 1) / 2) * gap, v: -row * gap });
  }
  return out;
}
