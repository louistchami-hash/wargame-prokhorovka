import { describe, expect, it } from "vitest";
import {
  bearingDeg, bboxOfPoints, convexHull, distPointPolyline, distPointSegment, GridIndex, headingVec, pointAlong,
  pointInPolygon, polygonArea, polylineLength, projectOnPolyline, resample, ringCentroid, ringSignedArea,
  segmentCrossesPolyline, segmentIntersection, simplify, slice, type Vec2,
} from "../../src/sim/core/geom";

const v = (x: number, y: number): Vec2 => ({ x, y });

describe("vecteurs et caps", () => {
  it("cap 0 = nord, 90 = est", () => {
    expect(bearingDeg(v(0, 0), v(0, 10))).toBe(0);
    expect(bearingDeg(v(0, 0), v(10, 0))).toBe(90);
    expect(bearingDeg(v(0, 0), v(0, -10))).toBe(180);
    expect(bearingDeg(v(0, 0), v(-10, 0))).toBe(270);
    const h = headingVec(90);
    expect(h.x).toBeCloseTo(1, 15);
    expect(h.y).toBeCloseTo(0, 15);
  });
});

describe("segments", () => {
  it("distance point-segment", () => {
    expect(distPointSegment(v(5, 5), v(0, 0), v(10, 0))).toBe(5);
    expect(distPointSegment(v(-3, 4), v(0, 0), v(10, 0))).toBe(5);
  });
  it("intersection", () => {
    const r = segmentIntersection(v(0, 0), v(10, 10), v(0, 10), v(10, 0));
    expect(r?.point).toEqual(v(5, 5));
    expect(segmentIntersection(v(0, 0), v(1, 1), v(2, 0), v(3, 1))).toBeNull();
    expect(segmentIntersection(v(0, 0), v(1, 0), v(0, 1), v(1, 1))).toBeNull(); // parallèles
  });
});

describe("polylignes", () => {
  const pl = [v(0, 0), v(100, 0), v(100, 100)];
  it("longueur, point le long, rééchantillonnage", () => {
    expect(polylineLength(pl)).toBe(200);
    expect(pointAlong(pl, 150)).toEqual(v(100, 50));
    expect(pointAlong(pl, -5)).toEqual(v(0, 0));
    expect(pointAlong(pl, 999)).toEqual(v(100, 100));
    const r = resample(pl, 5);
    expect(r).toHaveLength(5);
    expect(r[2]).toEqual(v(100, 0));
  });
  it("tranche, projection, distance", () => {
    expect(slice(pl, 50, 150)).toEqual([v(50, 0), v(100, 0), v(100, 50)]);
    const p = projectOnPolyline(v(120, 30), pl);
    expect(p.along).toBe(130);
    expect(p.dist).toBe(20);
    expect(distPointPolyline(v(50, -7), pl)).toBe(7);
  });
  it("franchissement d'une ligne (rivière, fossé)", () => {
    const river = [v(0, 50), v(200, 50)];
    expect(segmentCrossesPolyline(v(10, 0), v(10, 100), river)).toBe(true);
    expect(segmentCrossesPolyline(v(10, 0), v(10, 40), river)).toBe(false);
  });
  it("simplification de Douglas-Peucker", () => {
    const noisy = [v(0, 0), v(50, 0.2), v(100, -0.1), v(150, 0), v(150, 100)];
    expect(simplify(noisy, 1)).toEqual([v(0, 0), v(150, 0), v(150, 100)]);
  });
});

describe("polygones", () => {
  const square = [v(0, 0), v(10, 0), v(10, 10), v(0, 10)];
  const hole = [v(4, 4), v(6, 4), v(6, 6), v(4, 6)];
  it("aire, centroïde", () => {
    expect(ringSignedArea(square)).toBe(100);
    expect(ringSignedArea([...square].reverse())).toBe(-100);
    expect(polygonArea([square, hole])).toBe(96);
    expect(ringCentroid(square)).toEqual(v(5, 5));
  });
  it("point dans un polygone à trou", () => {
    expect(pointInPolygon(v(2, 2), [square, hole])).toBe(true);
    expect(pointInPolygon(v(5, 5), [square, hole])).toBe(false);
    expect(pointInPolygon(v(11, 5), [square, hole])).toBe(false);
    expect(pointInPolygon(v(10, 5), [square])).toBe(true); // bord
  });
  it("enveloppe convexe", () => {
    const pts = [v(0, 0), v(10, 0), v(5, 5), v(10, 10), v(0, 10), v(5, 0), v(2, 8)];
    const h = convexHull(pts);
    expect(h).toEqual([v(0, 0), v(10, 0), v(10, 10), v(0, 10)]);
    expect(ringSignedArea(h)).toBeGreaterThan(0);
    expect(bboxOfPoints(pts)).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 10 });
  });
});

describe("index spatial", () => {
  it("requêtes triées par id, indépendantes de l'ordre d'insertion", () => {
    const items = [
      { id: "c", p: v(10, 10) }, { id: "a", p: v(12, 9) }, { id: "b", p: v(500, 500) }, { id: "d", p: v(-20, 15) },
    ];
    const g1 = new GridIndex<{ id: string }>(100);
    const g2 = new GridIndex<{ id: string }>(100);
    items.forEach((it) => g1.insert({ id: it.id }, it.p));
    [...items].reverse().forEach((it) => g2.insert({ id: it.id }, it.p));
    const q1 = g1.queryRadius(v(0, 0), 50).map((i) => i.id);
    const q2 = g2.queryRadius(v(0, 0), 50).map((i) => i.id);
    expect(q1).toEqual(["a", "c", "d"]);
    expect(q2).toEqual(q1);
    g1.insert({ id: "a" }, v(1000, 1000)); // déplacement
    expect(g1.queryRadius(v(0, 0), 50).map((i) => i.id)).toEqual(["c", "d"]);
    g1.remove("c");
    expect(g1.size).toBe(3);
  });
});
