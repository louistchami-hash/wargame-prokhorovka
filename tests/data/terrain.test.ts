import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ElevationFile, TerrainData, type TerrainFeature } from "../../src/schema";
import { decodeElevation } from "../../src/sim/core/elevation";
import { dist, distPointPolyline, pointInPolygon, polylineLength } from "../../src/sim/core/geom";
import { bakeVector } from "../../tools/bake-terrain";
import { loadScenarioSources } from "../../tools/lib/scenario-files";

const dir = join(import.meta.dirname, "..", "..", "data", "scenarios", "prokhorovka-1943");
const terrain = TerrainData.parse(JSON.parse(readFileSync(join(dir, "baked", "terrain.json"), "utf8")));
const byType = (t: string): TerrainFeature[] => terrain.features.filter((f) => f.type === t);
const place = (name: string) => {
  const p = terrain.places.find((x) => x.name === name);
  if (!p) throw new Error(`lieu absent : ${name}`);
  return p;
};

describe("terrain du scénario : couches de la partie D §2", () => {
  it("la Psel, ses zones humides, ses ponts et gués", () => {
    const psel = terrain.features.find((f) => f.id === "psel");
    expect(psel?.kind === "line" && psel.type === "river").toBe(true);
    if (psel?.kind !== "line") return;
    expect(polylineLength(psel.geometry)).toBeGreaterThan(15_000);
    expect(byType("floodplain").length + byType("wetland").length).toBeGreaterThan(0);
    const crossings = terrain.features.filter((f) => f.kind === "crossing" && f.lineId === "psel");
    for (const t of ["bridge", "ford", "pontoon"]) expect(crossings.some((c) => c.type === t), t).toBe(true);
    for (const c of crossings) if (c.kind === "crossing") expect(distPointPolyline(c.pos, psel.geometry)).toBeLessThan(5);
  });

  it("la voie ferrée en remblai, la route Belgorod–Prokhorovka et le fossé antichar près de 252.2", () => {
    expect(byType("rail_embankment")).toHaveLength(1);
    const road = byType("road_main").find((f) => f.name === "Route Belgorod–Prokhorovka");
    expect(road).toBeDefined();
    const ditch = byType("at_ditch");
    expect(ditch).toHaveLength(1);
    const d = ditch[0]!;
    if (d.kind === "line") expect(distPointPolyline(place("Cote 252.2").pos, d.geometry)).toBeLessThan(1500);
  });

  it("trois balki entre les villages de la Psel et la voie ferrée", () => {
    const balki = byType("balka");
    expect(balki.map((b) => b.name).sort()).toEqual(["Balka d'Andreyevka", "Balka de Mikhailovka", "Balka de Vasilyevka"]);
    for (const b of balki) expect(b.prov.note).toMatch(/trois ravins profonds/);
  });

  it("villages, sovkhozes et cotes nommées", () => {
    for (const n of ["Prokhorovka", "Vasilyevka", "Andreyevka", "Mikhailovka", "Bogoroditskoye", "Petrovka", "Krasny Oktiabr", "Prelestnoe",
      "Storozhevoye", "Iamki", "Vinogradovka", "Belenikhino"]) place(n);
    for (const n of ["Sovkhoz Oktiabrski", "Sovkhoz Komsomolets"]) {
      const s = place(n);
      expect(s.kind).toBe("sovkhoz");
      const area = terrain.features.find((f) => f.kind === "area" && f.type === "sovkhoz" && f.name === n);
      expect(area?.kind === "area" && pointInPolygon(s.pos, area.geometry), n).toBe(true);
    }
    for (const [n, z] of [["Cote 252.2", 252.2], ["Cote 241.6", 241.6], ["Cote 226.6", 226.6]] as const) {
      expect(place(n).elevation_m).toBe(z);
      expect(place(n).kind).toBe("height");
    }
    // Repères de distance documentés : Storozhevoye à ~3,5 km au sud de 252.2 (Dupuy).
    expect(dist(place("Storozhevoye").pos, place("Cote 252.2").pos)).toBeGreaterThan(3000);
    expect(dist(place("Storozhevoye").pos, place("Cote 252.2").pos)).toBeLessThan(4200);
  });

  it("tout est dans l'emprise, et toute donnée porte sa provenance", () => {
    const b = terrain.bounds;
    const inB = (p: { x: number; y: number }): boolean => p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY;
    for (const p of terrain.places) expect(inB(p.pos), p.name).toBe(true);
    for (const f of terrain.features) expect(["A", "B", "C", "design"]).toContain(f.prov.confidence);
  });
});

describe("cuisson", () => {
  it("les fichiers cuits correspondent aux sources (sinon : npm run bake)", () => {
    const v = bakeVector(loadScenarioSources("prokhorovka-1943"));
    expect(terrain.meta.sourcesHash).toBe(v.sourcesHash);
    expect(terrain.features).toEqual(v.features);
    expect(terrain.places).toEqual(v.places);
  });
  it("le raster d'altitude a la bonne taille et des valeurs plausibles", () => {
    const e = terrain.elevation;
    const file = ElevationFile.parse(JSON.parse(readFileSync(join(dir, "baked", e.file), "utf8")));
    const z = decodeElevation(file);
    expect(z.length).toBe(e.cols * e.rows);
    let min = Infinity, max = -Infinity;
    for (const v of z) { min = Math.min(min, v); max = Math.max(max, v); }
    expect(min / 10).toBeGreaterThan(100);
    expect(max / 10).toBeLessThan(300);
  });
});
