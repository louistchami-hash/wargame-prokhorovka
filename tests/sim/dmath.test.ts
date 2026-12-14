import { describe, expect, it } from "vitest";
import {
  dacos, dasin, datan, datan2, dcos, dexp, dhypot, dlog, dpow, dsin, dtan, ldexp, PI, wrapDeg360, wrapPi,
} from "../../src/sim/core/dmath";
import { Rng } from "../../src/sim/core/rng";

/** Erreur relative bornée (ou absolue près de zéro). */
function close(a: number, b: number, rel = 4e-16, abs = 1e-300): boolean {
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.isNaN(a) && Number.isNaN(b);
  if (a === b) return true;
  return Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b)));
}

function sweep(fn: (x: number) => void, lo: number, hi: number, n = 20000, seed = 1): void {
  const r = new Rng(seed);
  for (let i = 0; i < n; i++) fn(lo + (hi - lo) * r.next());
}

describe("dmath : précision par rapport à Math", () => {
  it("sin et cos sur [-1000, 1000]", () => {
    let worst = 0;
    sweep((x) => {
      worst = Math.max(worst, Math.abs(dsin(x) - Math.sin(x)), Math.abs(dcos(x) - Math.cos(x)));
    }, -1000, 1000);
    expect(worst).toBeLessThan(5e-16 * 1000); // erreur absolue (réduction d'argument)
  });

  it("sin et cos sur [-2π, 2π], erreur absolue ≤ 3e-16", () => {
    let worst = 0;
    sweep((x) => {
      worst = Math.max(worst, Math.abs(dsin(x) - Math.sin(x)), Math.abs(dcos(x) - Math.cos(x)));
    }, -2 * PI, 2 * PI);
    expect(worst).toBeLessThan(3e-16);
  });

  it("valeurs remarquables", () => {
    expect(dsin(0)).toBe(0);
    expect(dcos(0)).toBe(1);
    expect(dsin(PI / 2)).toBe(1);
    expect(Math.abs(dcos(PI / 2))).toBeLessThan(1e-16);
    expect(Math.abs(dsin(PI))).toBeLessThan(2e-16);
    expect(dcos(PI)).toBe(-1);
    expect(Number.isNaN(dsin(Infinity))).toBe(true);
    expect(close(dtan(PI / 4), 1, 4e-16)).toBe(true);
  });

  it("atan et atan2 sur tous les quadrants", () => {
    sweep((x) => expect(close(datan(x), Math.atan(x), 3e-16)).toBe(true), -50, 50);
    const r = new Rng(3);
    for (let i = 0; i < 20000; i++) {
      const y = r.range(-1e4, 1e4);
      const x = r.range(-1e4, 1e4);
      expect(close(datan2(y, x), Math.atan2(y, x), 5e-16)).toBe(true);
    }
    expect(datan2(0, 0)).toBe(0);
    expect(datan2(1, 0)).toBe(PI / 2);
    expect(datan2(-1, 0)).toBe(-PI / 2);
    expect(datan2(0, -1)).toBe(PI);
    expect(datan2(-0, -1)).toBe(-PI);
  });

  it("asin, acos", () => {
    sweep((x) => {
      expect(Math.abs(dasin(x) - Math.asin(x))).toBeLessThan(1e-15);
      expect(Math.abs(dacos(x) - Math.acos(x))).toBeLessThan(1e-15);
    }, -1, 1);
  });

  it("exp sur [-700, 700]", () => {
    sweep((x) => expect(close(dexp(x), Math.exp(x), 4e-16)).toBe(true), -700, 700);
    sweep((x) => expect(close(dexp(x), Math.exp(x), 3e-16)).toBe(true), -5, 5, 20000, 9);
    expect(dexp(0)).toBe(1);
    expect(dexp(1000)).toBe(Infinity);
    expect(dexp(-1000)).toBe(0);
  });

  it("log sur plusieurs ordres de grandeur, sous-normaux compris", () => {
    sweep((x) => expect(close(dlog(x), Math.log(x), 3e-16)).toBe(true), 1e-6, 10);
    sweep((x) => expect(close(dlog(x), Math.log(x), 3e-16)).toBe(true), 10, 1e9, 20000, 4);
    expect(close(dlog(5e-324), Math.log(5e-324))).toBe(true);
    expect(dlog(1)).toBe(0);
    expect(dlog(0)).toBe(-Infinity);
    expect(Number.isNaN(dlog(-1))).toBe(true);
  });

  it("pow : exposants entiers exacts, réels proches", () => {
    expect(dpow(2, 10)).toBe(1024);
    expect(dpow(3, -2)).toBe(1 / 9);
    expect(dpow(-2, 3)).toBe(-8);
    expect(dpow(7, 0)).toBe(1);
    sweep((x) => expect(close(dpow(x, 1.7), Math.pow(x, 1.7), 2e-15)).toBe(true), 0.01, 100);
    sweep((y) => expect(close(dpow(0.93, y), Math.pow(0.93, y), 2e-15)).toBe(true), -30, 30, 5000, 2);
  });

  it("ldexp, hypot, angles", () => {
    expect(ldexp(1, 10)).toBe(1024);
    expect(ldexp(1, -1074)).toBe(5e-324);
    expect(ldexp(1, 1024)).toBe(Infinity);
    expect(dhypot(3, 4)).toBe(5);
    expect(wrapDeg360(-90)).toBe(270);
    expect(wrapDeg360(720)).toBe(0);
    expect(close(wrapPi(3 * PI), PI)).toBe(true);
    expect(close(wrapPi(-PI / 2 - 4 * PI), -PI / 2, 1e-15)).toBe(true);
  });
});

/**
 * Empreintes binaires figées. Si l'une change, le moteur ne donnerait plus les mêmes parties :
 * c'est une rupture de compatibilité (relectures, sauvegardes, multijoueur) à traiter consciemment.
 */
describe("dmath : résultats figés au bit près", () => {
  const bits = (x: number): string => {
    const v = new DataView(new ArrayBuffer(8));
    v.setFloat64(0, x);
    return v.getBigUint64(0).toString(16).padStart(16, "0");
  };
  const inputs = [0.1, 0.5, 1, 1.234567, 2.5, 10, 123.456, -3.3, 1000.25];
  it("sin, cos, atan2, exp, log", () => {
    const got = inputs.map((x) => [bits(dsin(x)), bits(dcos(x)), bits(datan2(x, 1.5)), bits(dexp(x / 10)), bits(dlog(Math.abs(x)))].join(" "));
    expect(got).toMatchSnapshot();
  });
});
