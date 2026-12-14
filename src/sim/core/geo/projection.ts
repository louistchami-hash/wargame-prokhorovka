/**
 * Projection Transverse Mercator locale (ellipsoïde WGS84, k0 = 1), centrée sur l'origine du scénario.
 * Repère : x vers l'est, y vers le nord, en mètres. Formules de Snyder (USGS PP 1395, 1987, p. 61-64),
 * précision sub-millimétrique à quelques dizaines de kilomètres de l'origine.
 * Maths déterministes (dmath) : le même point projeté donne le même résultat partout.
 */
import { DEG2RAD, dcos, dsin, dtan, RAD2DEG } from "../dmath";
import type { Vec2 } from "../geom/vec";

const A = 6378137;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const EP2 = E2 / (1 - E2);
const E4 = E2 * E2;
const E6 = E4 * E2;
const M1 = 1 - E2 / 4 - (3 * E4) / 64 - (5 * E6) / 256;
const M2 = (3 * E2) / 8 + (3 * E4) / 32 + (45 * E6) / 1024;
const M3 = (15 * E4) / 256 + (45 * E6) / 1024;
const M4 = (35 * E6) / 3072;

/** Longueur de l'arc de méridien depuis l'équateur. */
function meridianArc(phi: number): number {
  return A * (M1 * phi - M2 * dsin(2 * phi) + M3 * dsin(4 * phi) - M4 * dsin(6 * phi));
}

export interface LatLon { lat: number; lon: number }

export class LocalProjection {
  private readonly phi0: number;
  private readonly lam0: number;
  private readonly m0: number;

  constructor(readonly origin: LatLon) {
    this.phi0 = origin.lat * DEG2RAD;
    this.lam0 = origin.lon * DEG2RAD;
    this.m0 = meridianArc(this.phi0);
  }

  /** WGS84 (degrés) → mètres locaux. */
  forward(p: LatLon): Vec2 {
    const phi = p.lat * DEG2RAD;
    const s = dsin(phi);
    const c = dcos(phi);
    const t = dtan(phi);
    const N = A / Math.sqrt(1 - E2 * s * s);
    const T = t * t;
    const C = EP2 * c * c;
    const Aa = (p.lon * DEG2RAD - this.lam0) * c;
    const A2 = Aa * Aa;
    const x = N * (Aa + ((1 - T + C) * A2 * Aa) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * EP2) * A2 * A2 * Aa) / 120);
    const y = meridianArc(phi) - this.m0
      + N * t * (A2 / 2 + ((5 - T + 9 * C + 4 * C * C) * A2 * A2) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * EP2) * A2 * A2 * A2) / 720);
    return { x, y };
  }

  /** Mètres locaux → WGS84 (degrés). */
  inverse(v: Vec2): LatLon {
    const M = this.m0 + v.y;
    const mu = M / (A * M1);
    const sq = Math.sqrt(1 - E2);
    const e1 = (1 - sq) / (1 + sq);
    const e1_2 = e1 * e1;
    const phi1 = mu + ((3 * e1) / 2 - (27 * e1_2 * e1) / 32) * dsin(2 * mu)
      + ((21 * e1_2) / 16 - (55 * e1_2 * e1_2) / 32) * dsin(4 * mu)
      + ((151 * e1_2 * e1) / 96) * dsin(6 * mu)
      + ((1097 * e1_2 * e1_2) / 512) * dsin(8 * mu);
    const s1 = dsin(phi1);
    const c1 = dcos(phi1);
    const t1 = dtan(phi1);
    const C1 = EP2 * c1 * c1;
    const T1 = t1 * t1;
    const w = 1 - E2 * s1 * s1;
    const N1 = A / Math.sqrt(w);
    const R1 = (A * (1 - E2)) / (w * Math.sqrt(w));
    const D = v.x / N1;
    const D2 = D * D;
    const phi = phi1 - ((N1 * t1) / R1) * (D2 / 2 - ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D2 * D2) / 24
      + ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D2 * D2 * D2) / 720);
    const lam = this.lam0 + (D - ((1 + 2 * T1 + C1) * D2 * D) / 6
      + ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D2 * D2 * D) / 120) / c1;
    return { lat: phi * RAD2DEG, lon: lam * RAD2DEG };
  }
}
