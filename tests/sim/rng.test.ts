import { describe, expect, it } from "vitest";
import { deriveSeed, hashString32, Rng } from "../../src/sim/core/rng";

describe("Rng (xoshiro128**)", () => {
  it("reproduit l'implémentation de référence en C (état {1,2,3,4})", () => {
    const r = Rng.fromState([1, 2, 3, 4]);
    const out = Array.from({ length: 8 }, () => r.nextU32());
    // Valeurs produites par le code C de référence de Blackman & Vigna (xoshiro128starstar.c).
    expect(out).toEqual([11520, 0, 5927040, 70819200, 2031721883, 1637235492, 1287239034, 3734860849]);
  });

  it("même graine → même suite ; graines différentes → suites différentes", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const c = new Rng(43);
    const sa = Array.from({ length: 100 }, () => a.next());
    const sb = Array.from({ length: 100 }, () => b.next());
    const sc = Array.from({ length: 100 }, () => c.next());
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
  });

  it("sauvegarde et restauration de l'état", () => {
    const a = new Rng(7);
    for (let i = 0; i < 37; i++) a.nextU32();
    const st = a.getState();
    const b = Rng.fromState(st);
    expect(Array.from({ length: 20 }, () => a.nextU32())).toEqual(Array.from({ length: 20 }, () => b.nextU32()));
  });

  it("refuse l'état nul", () => {
    expect(() => Rng.fromState([0, 0, 0, 0])).toThrow();
  });

  it("next() est dans [0,1) et à peu près uniforme", () => {
    const r = new Rng(123);
    const bins = new Array<number>(10).fill(0);
    const N = 100_000;
    let sum = 0;
    for (let i = 0; i < N; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      sum += x;
      bins[Math.floor(x * 10)]!++;
    }
    expect(sum / N).toBeCloseTo(0.5, 2);
    for (const b of bins) expect(Math.abs(b - N / 10)).toBeLessThan(N / 10 * 0.05);
  });

  it("int(n) reste dans [0,n) et couvre toutes les valeurs", () => {
    const r = new Rng(5);
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const v = r.int(7);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
      seen.add(v);
    }
    expect(seen.size).toBe(7);
    expect(() => r.int(0)).toThrow();
    expect(() => r.int(2.5)).toThrow();
  });

  it("normal() a la bonne moyenne et le bon écart-type", () => {
    const r = new Rng(99);
    const N = 50_000;
    let s = 0;
    let s2 = 0;
    for (let i = 0; i < N; i++) {
      const x = r.normal(10, 2);
      s += x;
      s2 += x * x;
    }
    const mean = s / N;
    const sd = Math.sqrt(s2 / N - mean * mean);
    expect(mean).toBeCloseTo(10, 1);
    expect(sd).toBeCloseTo(2, 1);
  });

  it("shuffle est une permutation déterministe", () => {
    const a = new Rng(1).shuffle([1, 2, 3, 4, 5, 6, 7, 8]);
    const b = new Rng(1).shuffle([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe("dérivation des flux", () => {
  it("est stable (valeurs figées)", () => {
    expect(hashString32("")).toBe(0x811c9dc5);
    expect(hashString32("a")).toBe(0xe40c292c); // vecteur de test FNV-1a 32 bits
    const s = deriveSeed(1234, 3, 2, "combat");
    expect(s).toBe(deriveSeed(1234, 3, 2, "combat"));
  });

  it("sépare tours, sous-pas, systèmes et ordre des composantes", () => {
    const seeds = new Set([
      deriveSeed(1, 1, 0, "combat"),
      deriveSeed(1, 1, 1, "combat"),
      deriveSeed(1, 2, 0, "combat"),
      deriveSeed(1, 1, 0, "movement"),
      deriveSeed(2, 1, 0, "combat"),
      deriveSeed(1, 0, 1, "combat"),
    ]);
    expect(seeds.size).toBe(6);
  });

  it("ajouter un tirage dans un système ne décale pas un autre système", () => {
    const run = (extraDraws: number): number[] => {
      const combat = Rng.stream(77, 4, 2, "combat");
      for (let i = 0; i < extraDraws; i++) combat.next();
      const move = Rng.stream(77, 4, 2, "movement");
      return [move.next(), move.next()];
    };
    expect(run(0)).toEqual(run(10));
  });
});
