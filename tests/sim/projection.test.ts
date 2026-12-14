import { describe, expect, it } from "vitest";
import { LocalProjection } from "../../src/sim/core/geo/projection";

/** Distance de référence : rayons de courbure locaux de l'ellipsoïde WGS84 (exact à 1e-5 près sur 20 km). */
function ellipsoidDistance(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180;
  const e2 = 0.00669437999014;
  const phi = ((a.lat + b.lat) / 2) * r;
  const w = 1 - e2 * Math.sin(phi) ** 2;
  const N = 6378137 / Math.sqrt(w);
  const M = (6378137 * (1 - e2)) / (w * Math.sqrt(w));
  return Math.hypot((b.lon - a.lon) * r * N * Math.cos(phi), (b.lat - a.lat) * r * M);
}

describe("projection Transverse Mercator locale", () => {
  const proj = new LocalProjection({ lat: 51.0, lon: 36.64 });
  it("l'origine est en (0, 0)", () => {
    const o = proj.forward({ lat: 51.0, lon: 36.64 });
    expect(Math.abs(o.x)).toBeLessThan(1e-9);
    expect(Math.abs(o.y)).toBeLessThan(1e-9);
  });
  it("aller-retour au millimètre sur ±15 km", () => {
    for (const [lat, lon] of [[51.1, 36.48], [50.9, 36.8], [51.0345, 36.7325], [50.95, 36.5]] as const) {
      const p = proj.inverse(proj.forward({ lat, lon }));
      expect(Math.abs(p.lat - lat) * 111_000).toBeLessThan(0.001);
      expect(Math.abs(p.lon - lon) * 70_000).toBeLessThan(0.001);
    }
  });
  it("les distances projetées correspondent aux distances sur l'ellipsoïde (écart < 0,01 %)", () => {
    const a = { lat: 51.02257, lon: 36.57937 }; // Vasilyevka
    const b = { lat: 51.03455, lon: 36.73246 }; // Prokhorovka
    const pa = proj.forward(a);
    const pb = proj.forward(b);
    const d = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    expect(Math.abs(d / ellipsoidDistance(a, b) - 1)).toBeLessThan(1e-4);
  });
  it("x vers l'est, y vers le nord", () => {
    expect(proj.forward({ lat: 51.0, lon: 36.7 }).x).toBeGreaterThan(4000);
    expect(proj.forward({ lat: 51.05, lon: 36.64 }).y).toBeGreaterThan(5000);
  });
});
