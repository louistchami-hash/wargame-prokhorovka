import { describe, expect, it } from "vitest";
import { pointInRing, ringSignedArea } from "../../src/sim/core/geom";
import { buildUnitViews } from "../../src/sim/scenario/unitViews";
import { bufferConvex, formationEnvelope } from "../../src/sim/systems/envelope";
import { loadAssembled } from "../../tools/lib/scenario-files";

describe("enveloppes des formations", () => {
  it("élargissement d'un point, d'un segment et d'un triangle : contour fermé, sens trigonométrique", () => {
    const c = bufferConvex([{ x: 0, y: 0 }], 100);
    expect(c.every((p) => Math.abs(Math.hypot(p.x, p.y) - 100) < 1e-9)).toBe(true);
    const s = bufferConvex([{ x: 0, y: 0 }, { x: 1000, y: 0 }], 50);
    expect(ringSignedArea(s)).toBeGreaterThan(0);
    expect(pointInRing({ x: 500, y: 40 }, s)).toBe(true);
    expect(pointInRing({ x: 500, y: 60 }, s)).toBe(false);
    const t = bufferConvex([{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 0, y: 1000 }], 50);
    expect(ringSignedArea(t)).toBeGreaterThan(0);
    expect(pointInRing({ x: -40, y: 500 }, t)).toBe(true);
  });

  it("l'enveloppe d'une division contient ses éléments, sauf les éléments éloignés reliés par un trait", () => {
    const a = loadAssembled("prokhorovka-1943");
    const views = buildUnitViews(a.defs, a.states);
    for (const id of ["de.lssah", "su.18tk", "su.29tk"]) {
      const v = views.get(id)!;
      const e = formationEnvelope(v, a.states, { buffer_m: 200 });
      const far = new Set(e.outliers.map((o) => o.id));
      for (const l of v.leaves) if (!far.has(l)) expect(pointInRing(a.states[l]!.pos!, e.ring), `${id} : ${l}`).toBe(true);
      expect(e.outliers.length).toBeLessThan(v.leaves.length / 2);
    }
  });

  it("un élément très éloigné n'agrandit pas l'enveloppe", () => {
    const a = loadAssembled("prokhorovka-1943");
    const states = structuredClone(a.states);
    const views = buildUnitViews(a.defs, states);
    const v = views.get("su.18tk")!;
    const leaf = v.leaves.find((l) => !a.defsById.get(l)!.isHQ)!;
    states[leaf]!.pos = { x: v.pos.x + 9000, y: v.pos.y };
    const e = formationEnvelope(v, states, { buffer_m: 200 });
    expect(e.outliers.map((o) => o.id)).toContain(leaf);
    expect(pointInRing(states[leaf]!.pos!, e.ring)).toBe(false);
  });
});
