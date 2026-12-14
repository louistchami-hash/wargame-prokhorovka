/**
 * Vecteurs 2D en mètres. Repère local : x vers l'est, y vers le nord.
 * Les caps sont en degrés : 0 = nord, sens horaire (90 = est).
 */
import { datan2, dcos, DEG2RAD, dsin, RAD2DEG, wrapDeg360 } from "../dmath";

export interface Vec2 {
  x: number;
  y: number;
}

export const vec = (x: number, y: number): Vec2 => ({ x, y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, k: number): Vec2 => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
/** Produit vectoriel (composante z) : > 0 si b est à gauche de a. */
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
export const len2 = (a: Vec2): number => a.x * a.x + a.y * a.y;
export const len = (a: Vec2): number => Math.sqrt(len2(a));
export const dist2 = (a: Vec2, b: Vec2): number => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
};
export const dist = (a: Vec2, b: Vec2): number => Math.sqrt(dist2(a, b));
export const lerpVec = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/** Perpendiculaire à gauche (rotation de +90° dans le sens trigonométrique). */
export const perpLeft = (a: Vec2): Vec2 => ({ x: -a.y, y: a.x });
export const equals = (a: Vec2, b: Vec2, eps = 0): boolean => Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;

export function normalize(a: Vec2): Vec2 {
  const l = len(a);
  return l === 0 ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
}

/** Rotation trigonométrique (sens inverse des aiguilles) d'un angle en radians. */
export function rotate(a: Vec2, rad: number): Vec2 {
  const c = dcos(rad);
  const s = dsin(rad);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}

/** Cap de a vers b, en degrés [0, 360) : 0 = nord, 90 = est. */
export function bearingDeg(a: Vec2, b: Vec2): number {
  return wrapDeg360(datan2(b.x - a.x, b.y - a.y) * RAD2DEG);
}

/** Vecteur unitaire correspondant à un cap en degrés. */
export function headingVec(deg: number): Vec2 {
  const r = deg * DEG2RAD;
  return { x: dsin(r), y: dcos(r) };
}
