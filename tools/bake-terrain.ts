/**
 * `npm run bake [scénario]` : « cuit » les données géographiques d'un scénario.
 * - terrain.geojson (WGS84) → baked/terrain.json (mètres locaux, schéma TerrainData) ;
 * - tuiles d'altitude → baked/elevation.json (int16 en décimètres, base64, rangées du nord au sud) ;
 * - deployment.geojson → baked/deployment.json.
 * Sortie déterministe : coordonnées arrondies au centimètre, ordre des objets conservé.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DeploymentBaked, NamedPlace, Polygon, TerrainData, TerrainFeature, Vec2 } from "../src/schema";
import { DeploymentBaked as DeploymentBakedSchema, TerrainData as TerrainDataSchema } from "../src/schema";
import { elevationBBox } from "./fetch-elevation";
import { BAKE_GENERATOR, bakeSourcesHash, loadScenarioSources, type ScenarioSources } from "./lib/scenario-files";
import { downloadTiles, TerrariumMosaic, tileRange } from "./lib/terrarium";

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** Partie vectorielle de la cuisson (sans réseau) : objets, lieux, déploiement. */
export function bakeVector(src: ScenarioSources): { features: TerrainFeature[]; places: NamedPlace[]; placements: DeploymentBaked["placements"]; sourcesHash: string } {
  const proj = (lonlat: readonly number[]): Vec2 => {
    const p = src.projection.forward({ lon: lonlat[0]!, lat: lonlat[1]! });
    return { x: r2(p.x), y: r2(p.y) };
  };
  const ring = (coords: readonly (readonly number[])[]): Vec2[] => coords.slice(0, -1).map(proj); // GeoJSON répète le premier point

  const features: TerrainFeature[] = [];
  const places: NamedPlace[] = [];
  for (const f of src.terrain.features) {
    const p = f.properties;
    switch (p.layer) {
      case "area": {
        const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [];
        polys.forEach((poly, k) => {
          const geometry: Polygon = (poly as number[][][]).map(ring);
          features.push({ id: polys.length > 1 ? `${p.id}#${k + 1}` : p.id, kind: "area", type: p.type, geometry, ...(p.name ? { name: p.name } : {}), ...(p.names ? { names: p.names } : {}), prov: p.prov });
        });
        break;
      }
      case "line":
        if (f.geometry.type !== "LineString") throw new Error(`${p.id} : LineString attendue`);
        features.push({ id: p.id, kind: "line", type: p.type, geometry: f.geometry.coordinates.map(proj), ...(p.width_m ? { width_m: p.width_m } : {}), ...(p.name ? { name: p.name } : {}), ...(p.names ? { names: p.names } : {}), prov: p.prov });
        break;
      case "crossing":
        if (f.geometry.type !== "Point") throw new Error(`${p.id} : Point attendu`);
        features.push({
          id: p.id, kind: "crossing", type: p.type, pos: proj(f.geometry.coordinates), lineId: p.lineId, ...(p.name ? { name: p.name } : {}),
          capacity_perSubstep: p.capacity_perSubstep, ...(p.maxBridgeClass_t ? { maxBridgeClass_t: p.maxBridgeClass_t } : {}), ...(p.owner ? { owner: p.owner } : {}), prov: p.prov,
        });
        break;
      case "place":
        if (f.geometry.type !== "Point") throw new Error(`${p.id} : Point attendu`);
        places.push({ id: p.id, name: p.name, ...(p.names ? { names: p.names } : {}), kind: p.kind, pos: proj(f.geometry.coordinates), ...(p.elevation_m !== undefined ? { elevation_m: p.elevation_m } : {}), prov: p.prov });
        break;
    }
  }

  const placements = src.deployment.features.map((f) => ({
    unit: f.properties.unit, role: f.properties.role, pos: proj(f.geometry.coordinates), ...(f.properties.posture ? { posture: f.properties.posture } : {}), prov: f.properties.prov,
  }));
  return { features, places, placements, sourcesHash: bakeSourcesHash(src) };
}

export async function bake(id: string, log = console.log): Promise<{ terrain: TerrainData; deployment: DeploymentBaked; elevation: Int16Array }> {
  const src = loadScenarioSources(id);
  const { features, places, placements, sourcesHash } = bakeVector(src);

  // --- Altitude -----------------------------------------------------------------------------
  const map = src.scenario.map;
  const cell = map.elevation.cellSize_m;
  const ext = map.extent_m;
  const cols = Math.round((ext.maxX - ext.minX) / cell);
  const rows = Math.round((ext.maxY - ext.minY) / cell);
  const range = tileRange(elevationBBox(src), map.elevation.zoom);
  const tilesDir = join(src.dir, "elevation.src");
  await downloadTiles(range, tilesDir, log);
  const mosaic = new TerrariumMosaic(range, tilesDir);
  const elevation = new Int16Array(cols * rows);
  let min = Infinity;
  let max = -Infinity;
  for (let r = 0; r < rows; r++) {
    const y = ext.maxY - (r + 0.5) * cell;
    for (let c = 0; c < cols; c++) {
      const x = ext.minX + (c + 0.5) * cell;
      const ll = src.projection.inverse({ x, y });
      const z = mosaic.sample(ll.lat, ll.lon);
      elevation[r * cols + c] = Math.round(z * 10);
      if (z < min) min = z;
      if (z > max) max = z;
    }
  }

  const meta = { sourcesHash, generator: BAKE_GENERATOR };
  const terrain: TerrainData = TerrainDataSchema.parse({
    origin: map.origin,
    bounds: ext,
    elevation: {
      file: "elevation.json", cellSize_m: cell, cols, rows, format: "int16_dm", min_m: Math.round(min * 10) / 10, max_m: Math.round(max * 10) / 10,
      prov: { confidence: "B", source: ["aws-terrain-tiles"], note: `Tuiles terrarium z${map.elevation.zoom} (SRTM ~30 m, modèle de surface : bâti et arbres compris), rééchantillonnées en bilinéaire à ${cell} m.` },
    },
    types: { areas: src.types.areas, lines: src.types.lines },
    defaultArea: src.types.defaultArea,
    features,
    places,
    meta,
  });
  const deployment: DeploymentBaked = DeploymentBakedSchema.parse({
    placements,
    meta,
  });
  return { terrain, deployment, elevation };
}

export function writeBaked(src: ScenarioSources, out: Awaited<ReturnType<typeof bake>>): string {
  const dir = join(src.dir, src.scenario.map.baked);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "terrain.json"), JSON.stringify(out.terrain) + "\n");
  writeFileSync(join(dir, "deployment.json"), JSON.stringify(out.deployment, null, 1) + "\n");
  const buf = Buffer.alloc(out.elevation.length * 2);
  out.elevation.forEach((v, i) => buf.writeInt16LE(v, i * 2));
  const e = out.terrain.elevation;
  writeFileSync(join(dir, "elevation.json"), JSON.stringify({ format: "int16le-base64", unit: "dm", cols: e.cols, rows: e.rows, data: buf.toString("base64") }) + "\n");
  rmSync(join(dir, "elevation.bin"), { force: true });
  return dir;
}

if (process.argv[1]?.endsWith("bake-terrain.ts")) {
  const id = process.argv[2] ?? "prokhorovka-1943";
  const t0 = performance.now();
  const out = await bake(id);
  const dir = writeBaked(loadScenarioSources(id), out);
  const e = out.terrain.elevation;
  console.log(`Cuisson de ${id} : ${out.terrain.features.length} objets, ${out.terrain.places.length} lieux, ${out.deployment.placements.length} positions de départ ; altitude ${e.cols}×${e.rows} à ${e.cellSize_m} m (${e.min_m}–${e.max_m} m) → ${dir} (${Math.round(performance.now() - t0)} ms)`);
}
