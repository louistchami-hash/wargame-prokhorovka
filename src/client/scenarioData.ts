/**
 * Chargement des données du scénario dans le navigateur (fichiers cuits + ordre de bataille).
 * Ces fichiers sont validés par schéma avant chaque publication (`npm run validate`, tests) : le client ne fait
 * que des contrôles de cohérence légers, sans Zod, pour rester petit. Aucune règle de jeu ici.
 */
import deploymentUrl from "../../data/scenarios/prokhorovka-1943/baked/deployment.json?url";
import elevationUrl from "../../data/scenarios/prokhorovka-1943/baked/elevation.json?url";
import terrainUrl from "../../data/scenarios/prokhorovka-1943/baked/terrain.json?url";
import oobDeUrl from "../../data/scenarios/prokhorovka-1943/oob.de.json?url";
import oobSuUrl from "../../data/scenarios/prokhorovka-1943/oob.su.json?url";
import scenarioUrl from "../../data/scenarios/prokhorovka-1943/scenario.json?url";
import type { DeploymentBaked, OobFile, ScenarioFile, TerrainData, UnitDef } from "../schema";
import { decodeElevation, type ElevationFileLike } from "../sim/core/elevation";
import { buildFormationViews, type FormationView } from "../sim/scenario/formationView";

export interface ScenarioData {
  scenario: ScenarioFile;
  terrain: TerrainData;
  elevationDm: Int16Array;
  defs: UnitDef[];
  defsById: Map<string, UnitDef>;
  formations: FormationView[];
}

async function json(url: string): Promise<unknown> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`);
  return r.json();
}

function expect<T>(v: unknown, what: string, ok: (x: T) => boolean): T {
  if (!v || typeof v !== "object" || !ok(v as T)) throw new Error(`données invalides : ${what}`);
  return v as T;
}

export async function loadScenarioData(): Promise<ScenarioData> {
  const [scenarioJ, terrainJ, deployJ, deJ, suJ, elevJ] = await Promise.all([
    json(scenarioUrl), json(terrainUrl), json(deploymentUrl), json(oobDeUrl), json(oobSuUrl),
    json(elevationUrl),
  ]);
  const scenario = expect<ScenarioFile>(scenarioJ, "scenario", (x) => typeof x.id === "string" && !!x.map);
  const terrain = expect<TerrainData>(terrainJ, "terrain", (x) => Array.isArray(x.features) && !!x.elevation);
  const deployment = expect<DeploymentBaked>(deployJ, "déploiement", (x) => Array.isArray(x.placements));
  const de = expect<OobFile>(deJ, "ordre de bataille DE", (x) => Array.isArray(x.defs));
  const su = expect<OobFile>(suJ, "ordre de bataille SU", (x) => Array.isArray(x.defs));
  const defs = [...de.defs, ...su.defs];
  const e = terrain.elevation;
  const elevFile = expect<ElevationFileLike>(elevJ, "altitude", (x) => x.cols === e.cols && x.rows === e.rows);
  const elevationDm = decodeElevation(elevFile);
  const formations = buildFormationViews(defs, deployment.placements);
  return { scenario, terrain, elevationDm, defs, defsById: new Map(defs.map((d) => [d.id, d])), formations };
}
