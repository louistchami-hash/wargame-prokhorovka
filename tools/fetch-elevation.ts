/** `npm run fetch-elevation [scénario]` : télécharge les tuiles d'altitude couvrant l'emprise (+ 1 km). */
import { join } from "node:path";
import { downloadTiles, tileRange } from "./lib/terrarium";
import { loadScenarioSources } from "./lib/scenario-files";

export function elevationBBox(src: ReturnType<typeof loadScenarioSources>): { west: number; south: number; east: number; north: number } {
  const e = src.scenario.map.extent_m;
  const m = 1000;
  const corners = [
    src.projection.inverse({ x: e.minX - m, y: e.minY - m }), src.projection.inverse({ x: e.maxX + m, y: e.minY - m }),
    src.projection.inverse({ x: e.minX - m, y: e.maxY + m }), src.projection.inverse({ x: e.maxX + m, y: e.maxY + m }),
  ];
  return {
    west: Math.min(...corners.map((c) => c.lon)), east: Math.max(...corners.map((c) => c.lon)),
    south: Math.min(...corners.map((c) => c.lat)), north: Math.max(...corners.map((c) => c.lat)),
  };
}

if (process.argv[1]?.endsWith("fetch-elevation.ts")) {
  const id = process.argv[2] ?? "prokhorovka-1943";
  const src = loadScenarioSources(id);
  const range = tileRange(elevationBBox(src), src.scenario.map.elevation.zoom);
  await downloadTiles(range, join(src.dir, "elevation.src"));
}
