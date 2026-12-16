import { describe, expect, it } from "vitest";
import { arrowOutline, selfIntersects } from "../../src/render/geometry/arrow";

const opts = { width0: 22, width1: 16, headLength: 1.9, headWidth: 2.1 };

describe("flèches d'attaque", () => {
  it("droites, courbes, en S et en épingle : jamais d'auto-intersection", () => {
    const axes = [
      [{ x: 0, y: 0 }, { x: 300, y: 0 }],
      [{ x: 0, y: 0 }, { x: 150, y: 60 }, { x: 300, y: 0 }],
      [{ x: 0, y: 0 }, { x: 120, y: 80 }, { x: 240, y: -80 }, { x: 360, y: 0 }],
      [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 210, y: 60 }, { x: 20, y: 70 }],
      [{ x: 0, y: 0 }, { x: 40, y: 10 }, { x: 60, y: 40 }, { x: 50, y: 90 }, { x: 0, y: 120 }, { x: -80, y: 100 }],
    ];
    // Axes pseudo-aléatoires (générateur déterministe).
    let seed = 7;
    const rnd = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let k = 0; k < 200; k++) {
      const n = 2 + Math.floor(rnd() * 4);
      const pts = [{ x: 0, y: 0 }];
      for (let i = 1; i < n; i++) pts.push({ x: pts[i - 1]!.x + 60 + rnd() * 200, y: pts[i - 1]!.y + (rnd() - 0.5) * 300 });
      axes.push(pts);
    }
    let drawn = 0;
    for (const a of axes) {
      const poly = arrowOutline(a, opts);
      if (!poly.length) continue;
      drawn++;
      expect(selfIntersects(poly), JSON.stringify(a)).toBe(false);
    }
    expect(drawn).toBeGreaterThan(150);
  });

  it("la pointe est au bout de l'axe et alignée sur la fin du corps", () => {
    const poly = arrowOutline([{ x: 0, y: 0 }, { x: 400, y: 0 }], opts);
    const tip = poly.reduce((m, p) => (p.x > m.x ? p : m));
    expect(tip.x).toBeCloseTo(400, 5);
    expect(tip.y).toBeCloseTo(0, 5);
    const ys = poly.map((p) => p.y);
    expect(Math.max(...ys)).toBeCloseTo(-Math.min(...ys), 5);
  });
});
