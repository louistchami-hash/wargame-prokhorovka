/**
 * Générateur pseudo-aléatoire déterministe : xoshiro128** (Blackman & Vigna, 2018).
 *
 * - Toutes les opérations sont des opérations entières 32 bits (Math.imul, décalages),
 *   exactes et identiques sur tous les moteurs JavaScript.
 * - L'état (4 × uint32) est sérialisable : sauvegarde, relecture, multijoueur.
 * - Les flux sont dérivés par `deriveSeed(graine, tour, sous-pas, système)` : ajouter un tirage
 *   dans un système ne décale pas les tirages des autres.
 */
import { dcos, dlog, dsin, TWO_PI } from "./dmath";

export type RngState = [number, number, number, number];

const rotl = (x: number, k: number): number => ((x << k) | (x >>> (32 - k))) >>> 0;

/** Mélangeur SplitMix32 : sert à initialiser l'état et à dériver des graines. */
export function mix32(x: number): number {
  let z = (x + 0x9e3779b9) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  return (z ^ (z >>> 16)) >>> 0;
}

/** FNV-1a 32 bits sur une chaîne (UTF-16, unité par unité). */
export function hashString32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Dérive une graine 32 bits à partir d'une suite de composantes (nombres entiers ou chaînes).
 * Ex. `deriveSeed(seed, turn, substep, "combat")`.
 */
export function deriveSeed(...parts: (number | string)[]): number {
  let h = 0x6a09e667;
  for (const p of parts) {
    const v = typeof p === "string" ? hashString32(p) : p >>> 0;
    h = mix32((h ^ v) >>> 0);
    // Deuxième passe pour séparer les composantes (a,b) de (b,a).
    h = mix32((h + 0x2545f491) >>> 0);
  }
  return h;
}

export class Rng {
  private s0: number;
  private s1: number;
  private s2: number;
  private s3: number;

  /** Initialise à partir d'une graine 32 bits (via SplitMix32). */
  constructor(seed: number) {
    let x = seed >>> 0;
    const next = (): number => {
      x = (x + 0x9e3779b9) >>> 0;
      return mix32(x);
    };
    this.s0 = next();
    this.s1 = next();
    this.s2 = next();
    this.s3 = next();
    if ((this.s0 | this.s1 | this.s2 | this.s3) === 0) this.s0 = 1;
  }

  static fromState(state: RngState): Rng {
    const r = new Rng(0);
    r.setState(state);
    return r;
  }

  /** Flux dédié à un système pour un sous-pas donné. */
  static stream(seed: number, turn: number, substep: number, system: string): Rng {
    return new Rng(deriveSeed(seed, turn, substep, system));
  }

  getState(): RngState {
    return [this.s0, this.s1, this.s2, this.s3];
  }

  setState(state: RngState): void {
    const [a, b, c, d] = state;
    if (((a | b | c | d) >>> 0) === 0) throw new Error("Rng: état nul interdit");
    this.s0 = a >>> 0;
    this.s1 = b >>> 0;
    this.s2 = c >>> 0;
    this.s3 = d >>> 0;
  }

  /** Entier non signé 32 bits. */
  nextU32(): number {
    const result = Math.imul(rotl(Math.imul(this.s1, 5) >>> 0, 7), 9) >>> 0;
    const t = (this.s1 << 9) >>> 0;
    this.s2 = (this.s2 ^ this.s0) >>> 0;
    this.s3 = (this.s3 ^ this.s1) >>> 0;
    this.s1 = (this.s1 ^ this.s2) >>> 0;
    this.s0 = (this.s0 ^ this.s3) >>> 0;
    this.s2 = (this.s2 ^ t) >>> 0;
    this.s3 = rotl(this.s3, 11);
    return result;
  }

  /** Réel uniforme dans [0, 1), 53 bits de précision. */
  next(): number {
    const a = this.nextU32() >>> 5; // 27 bits
    const b = this.nextU32() >>> 6; // 26 bits
    return (a * 67108864 + b) / 9007199254740992;
  }

  /** Réel uniforme dans [min, max). */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Entier uniforme dans [0, n), sans biais (rejet). n ≤ 2^32. */
  int(n: number): number {
    if (!(n > 0) || n > 4294967296 || Math.floor(n) !== n) throw new Error(`Rng.int: n invalide (${n})`);
    if (n === 4294967296) return this.nextU32();
    const limit = 4294967296 - (4294967296 % n);
    let x = this.nextU32();
    while (x >= limit) x = this.nextU32();
    return x % n;
  }

  /** Vrai avec la probabilité p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /** Loi normale (Box-Muller, maths déterministes). */
  normal(mean = 0, sd = 1): number {
    let u = this.next();
    while (u === 0) u = this.next();
    const v = this.next();
    return mean + sd * Math.sqrt(-2 * dlog(u)) * dcos(TWO_PI * v);
  }

  /** Paire de normales indépendantes (évite de gaspiller un tirage). */
  normalPair(): [number, number] {
    let u = this.next();
    while (u === 0) u = this.next();
    const v = this.next();
    const r = Math.sqrt(-2 * dlog(u));
    return [r * dcos(TWO_PI * v), r * dsin(TWO_PI * v)];
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error("Rng.pick: liste vide");
    return items[this.int(items.length)] as T;
  }

  /** Mélange de Fisher-Yates, en place. */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const tmp = items[i] as T;
      items[i] = items[j] as T;
      items[j] = tmp;
    }
    return items;
  }
}
