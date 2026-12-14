/**
 * Maths déterministes pour le moteur.
 *
 * `Math.sin`, `cos`, `exp`, `log`, `atan2`, `pow`, `hypot`… ne sont pas garantis identiques au dernier bit
 * d'un moteur JavaScript à l'autre (V8, SpiderMonkey, JavaScriptCore). Ici, tout est écrit avec les
 * quatre opérations, `Math.sqrt`, `Math.floor`, `Math.abs` et des manipulations de bits : ces opérations
 * sont exactes en IEEE 754, donc le résultat est le même partout.
 *
 * Algorithmes et coefficients : fdlibm (Sun Microsystems, 1993), noyaux `__kernel_sin`, `__kernel_cos`,
 * `atan`, `__ieee754_exp`, `__ieee754_log`. Précision ≈ 1 ulp sur les plages utiles du jeu.
 */

export const PI = 3.141592653589793;
export const TWO_PI = 6.283185307179586;
export const HALF_PI = 1.5707963267948966;
const PI_LO = 1.2246467991473532e-16;
export const LN2 = 0.6931471805599453;
export const DEG2RAD = PI / 180;
export const RAD2DEG = 180 / PI;

// --- Accès aux bits d'un double --------------------------------------------------------------
const buf = new DataView(new ArrayBuffer(8));

function hiWord(x: number): number {
  buf.setFloat64(0, x);
  return buf.getUint32(0);
}

/** 2^k exact pour k entier dans [-1022, 1023]. */
function pow2i(k: number): number {
  buf.setUint32(0, ((k + 1023) << 20) >>> 0);
  buf.setUint32(4, 0);
  return buf.getFloat64(0);
}

/** x × 2^k, exact tant que le résultat est normal. */
export function ldexp(x: number, k: number): number {
  while (k > 1023) {
    x *= 8.98846567431158e307; // 2^1023
    k -= 1023;
    if (!Number.isFinite(x)) return x;
  }
  while (k < -1022) {
    x *= 2.2250738585072014e-308; // 2^-1022
    k += 1022;
    if (x === 0) return x;
  }
  return x * pow2i(k);
}

/** Décompose x > 0 fini en m × 2^e avec m dans [1, 2). */
function frexp1(x: number): [number, number] {
  let e = 0;
  if (x < 2.2250738585072014e-308) {
    x *= 18014398509481984; // 2^54 : sous-normal → normal
    e = -54;
  }
  buf.setFloat64(0, x);
  const hi = buf.getUint32(0);
  e += ((hi >>> 20) & 0x7ff) - 1023;
  buf.setUint32(0, ((hi & 0x800fffff) | 0x3ff00000) >>> 0);
  return [buf.getFloat64(0), e];
}

// --- sin / cos ---------------------------------------------------------------------------------
const S1 = -1.66666666666666324348e-1;
const S2 = 8.33333333332248946124e-3;
const S3 = -1.98412698298579493134e-4;
const S4 = 2.75573137070700676789e-6;
const S5 = -2.50507602534068634195e-8;
const S6 = 1.58969099521155010221e-10;

const C1 = 4.16666666666666019037e-2;
const C2 = -1.38888888888741095749e-3;
const C3 = 2.48015872894767294178e-5;
const C4 = -2.75573143513906633035e-7;
const C5 = 2.08757232129817482790e-9;
const C6 = -1.13596475577881948265e-11;

function kSin(x: number): number {
  const z = x * x;
  const v = z * x;
  const r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return x + v * (S1 + z * r);
}

function kCos(x: number): number {
  const z = x * x;
  const r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  const hz = 0.5 * z;
  const w = 1 - hz;
  return w + ((1 - w - hz) + z * r);
}

// π/2 découpé en trois parties (fdlibm, réduction de Cody-Waite).
const INV_PIO2 = 6.36619772367581382433e-1;
const PIO2_1 = 1.57079632673412561417;
const PIO2_2 = 6.07710050630396597660e-11;
const PIO2_3 = 2.02226624871116645580e-21;
const PIO2_3T = 8.47842766036889956997e-32;

/** Réduit x en r ∈ [-π/4, π/4] et renvoie le quadrant n (mod 4). */
function reduce(x: number): [number, number] {
  const n = Math.floor(x * INV_PIO2 + 0.5);
  const r = ((x - n * PIO2_1) - n * PIO2_2) - n * PIO2_3 - n * PIO2_3T;
  return [r, ((n % 4) + 4) % 4];
}

export function dsin(x: number): number {
  if (!Number.isFinite(x)) return NaN;
  if (Math.abs(x) <= 0.7853981633974483) return kSin(x);
  const [r, q] = reduce(x);
  switch (q) {
    case 0: return kSin(r);
    case 1: return kCos(r);
    case 2: return -kSin(r);
    default: return -kCos(r);
  }
}

export function dcos(x: number): number {
  if (!Number.isFinite(x)) return NaN;
  if (Math.abs(x) <= 0.7853981633974483) return kCos(x);
  const [r, q] = reduce(x);
  switch (q) {
    case 0: return kCos(r);
    case 1: return -kSin(r);
    case 2: return -kCos(r);
    default: return kSin(r);
  }
}

export function dtan(x: number): number {
  return dsin(x) / dcos(x);
}

// --- atan / atan2 ------------------------------------------------------------------------------
const ATANHI = [4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.57079632679489655800];
const ATANLO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT = [
  3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1,
  -1.11111104054623557880e-1, 9.09088713343650656196e-2, -7.69187620504482999495e-2,
  6.66107313738753120669e-2, -5.83357013379057348645e-2, 4.97687799461593236017e-2,
  -3.65315727442169155270e-2, 1.62858201153657823623e-2,
] as const;

export function datan(x: number): number {
  if (Number.isNaN(x)) return NaN;
  const sign = x < 0 || Object.is(x, -0) ? -1 : 1;
  let ax = Math.abs(x);
  if (ax >= 7.378697629483821e19) return sign * (ATANHI[3]! + ATANLO[3]!); // 2^66
  let id: number;
  if (ax < 0.4375) {
    if (ax < 1.862645149230957e-9) return x; // 2^-29
    id = -1;
  } else if (ax < 1.1875) {
    if (ax < 0.6875) { id = 0; ax = (2 * ax - 1) / (2 + ax); }
    else { id = 1; ax = (ax - 1) / (ax + 1); }
  } else if (ax < 2.4375) { id = 2; ax = (ax - 1.5) / (1 + 1.5 * ax); }
  else { id = 3; ax = -1 / ax; }
  const z = ax * ax;
  const w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  if (id < 0) return sign * (ax - ax * (s1 + s2));
  const r = ATANHI[id]! - ((ax * (s1 + s2) - ATANLO[id]!) - ax);
  return sign * r;
}

export function datan2(y: number, x: number): number {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  if (x === 0 && y === 0) {
    const yNeg = Object.is(y, -0);
    const xNeg = Object.is(x, -0);
    if (xNeg) return yNeg ? -PI : PI;
    return yNeg ? -0 : 0;
  }
  if (x === 0) return y > 0 ? HALF_PI : -HALF_PI;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    // Cas limites rares : on garde des valeurs exactes connues.
    if (!Number.isFinite(x) && !Number.isFinite(y)) {
      const a = x > 0 ? PI / 4 : (3 * PI) / 4;
      return y > 0 ? a : -a;
    }
    if (!Number.isFinite(y)) return y > 0 ? HALF_PI : -HALF_PI;
    if (x > 0) return y >= 0 && !Object.is(y, -0) ? 0 : -0;
    return y >= 0 && !Object.is(y, -0) ? PI : -PI;
  }
  const a = datan(Math.abs(y / x));
  if (x > 0) return y >= 0 ? a : -a;
  // x < 0
  const r = PI - (a - PI_LO);
  return y >= 0 && !Object.is(y, -0) ? r : -r;
}

export function dasin(x: number): number {
  if (x > 1 || x < -1) return NaN;
  return datan2(x, Math.sqrt((1 - x) * (1 + x)));
}

export function dacos(x: number): number {
  if (x > 1 || x < -1) return NaN;
  return datan2(Math.sqrt((1 - x) * (1 + x)), x);
}

// --- exp / log / pow ---------------------------------------------------------------------------
const LN2_HI = 6.93147180369123816490e-1;
const LN2_LO = 1.90821492927058770002e-10;
const INV_LN2 = 1.44269504088896338700;
const P1 = 1.66666666666666019037e-1;
const P2 = -2.77777777770155933842e-3;
const P3 = 6.61375632143793436117e-5;
const P4 = -1.65339022054652515390e-6;
const P5 = 4.13813679705723846039e-8;

export function dexp(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x > 709.782712893384) return Infinity;
  if (x < -745.1332191019411) return 0;
  if (Math.abs(x) < 3.725290298461914e-9) return 1 + x; // 2^-28
  const k = Math.floor(x * INV_LN2 + 0.5);
  const hi = x - k * LN2_HI;
  const lo = k * LN2_LO;
  const r = hi - lo;
  const t = r * r;
  const c = r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  const y = 1 - ((lo - (r * c) / (2 - c)) - hi);
  return ldexp(y, k);
}

const LG1 = 6.666666666666735130e-1;
const LG2 = 3.999999999940941908e-1;
const LG3 = 2.857142874366239149e-1;
const LG4 = 2.222219843214978396e-1;
const LG5 = 1.818357216161805012e-1;
const LG6 = 1.531383769920937332e-1;
const LG7 = 1.479819860511658591e-1;

/** Logarithme naturel. */
export function dlog(x: number): number {
  if (Number.isNaN(x) || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  let [m, k] = frexp1(x);
  // Ramène m dans [√2/2, √2).
  if (m > 1.4142135623730951) {
    m *= 0.5;
    k += 1;
  }
  const f = m - 1;
  const s = f / (2 + f);
  const z = s * s;
  const w = z * z;
  const t1 = w * (LG2 + w * (LG4 + w * LG6));
  const t2 = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7)));
  const R = t2 + t1;
  const hfsq = 0.5 * f * f;
  return k * LN2_HI - ((hfsq - (s * (hfsq + R) + k * LN2_LO)) - f);
}

export function dlog2(x: number): number {
  return dlog(x) / LN2;
}

export function dlog10(x: number): number {
  return dlog(x) / 2.302585092994046;
}

/**
 * Puissance. Exposant entier (|y| ≤ 2^31) : exponentiation rapide exacte en ordre d'opérations fixe.
 * Sinon exp(y·log x) : précision réduite pour de très grands résultats, suffisante pour le jeu.
 */
export function dpow(x: number, y: number): number {
  if (y === 0) return 1;
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  if (Number.isInteger(y) && Math.abs(y) <= 2147483648) {
    let n = Math.abs(y);
    let base = x;
    let acc = 1;
    while (n > 0) {
      if (n % 2 === 1) acc *= base;
      n = Math.floor(n / 2);
      if (n > 0) base *= base;
    }
    return y < 0 ? 1 / acc : acc;
  }
  if (x < 0) return NaN;
  if (x === 0) return y > 0 ? 0 : Infinity;
  return dexp(y * dlog(x));
}

// --- Divers ------------------------------------------------------------------------------------
export const dsqrt = Math.sqrt; // correctement arrondi en IEEE 754 : déterministe.

/** √(x² + y²). `Math.hypot` n'est pas garanti identique d'un moteur à l'autre. */
export function dhypot(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Ramène un angle en radians dans (-π, π]. */
export function wrapPi(a: number): number {
  let r = a - TWO_PI * Math.floor((a + PI) / TWO_PI);
  if (r <= -PI) r += TWO_PI;
  return r;
}

/** Ramène un angle en degrés dans [0, 360). */
export function wrapDeg360(d: number): number {
  const r = d - 360 * Math.floor(d / 360);
  return r >= 360 ? 0 : r;
}

/** Fonction logistique 1 / (1 + e^-x). */
export function sigmoid(x: number): number {
  return 1 / (1 + dexp(-x));
}

/** Indique si la valeur est « hi word » nulle : utilitaire de test interne. */
export const _internal = { hiWord, pow2i, frexp1 };
