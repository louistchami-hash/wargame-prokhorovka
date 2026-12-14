/**
 * Chargement des données du scénario dans le navigateur (fichiers cuits + ordre de bataille), validées par Zod.
 * Le client ne fait que lire : aucune règle ici.
 */
import deploymentUrl from "../../data/scenarios/prokhorovka-1943/baked/deployment.json?url";
import elevationUrl from "../../data/scenarios/prokhorovka-1943/baked/elevation.bin?url";
import terrainUrl from "../../data/scenarios/prokhorovka-1943/baked/terrain.json?url";
import oobDeUrl from "../../data/scenarios/prokhorovka-1943/oob.de.json?url";
import oobSuUrl from "../../data/scenarios/prokhorovka-1943/oob.su.json?url";
import scenarioUrl from "../../data/scenarios/prokhorovka-1943/scenario.json?url";
import { DeploymentBaked, OobFile, ScenarioFile, TerrainData, type UnitDef } from "../schema";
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

export async function loadScenarioData(): Promise<ScenarioData> {
  const [scenarioJ, terrainJ, deployJ, deJ, suJ, elevBuf] = await Promise.all([
    json(scenarioUrl), json(terrainUrl), json(deploymentUrl), json(oobDeUrl), json(oobSuUrl),
    fetch(elevationUrl).then((r) => { if (!r.ok) throw new Error(`altitude : HTTP ${r.status}`); return r.arrayBuffer(); }),
  ]);
  const scenario = ScenarioFile.parse(scenarioJ);
  const terrain = TerrainData.parse(terrainJ);
  const deployment = DeploymentBaked.parse(deployJ);
  const defs = [...OobFile.parse(deJ).defs, ...OobFile.parse(suJ).defs];
  const e = terrain.elevation;
  if (elevBuf.byteLength !== e.cols * e.rows * 2) throw new Error("raster d'altitude : taille inattendue");
  // Petit-boutiste : identique à l'ordre natif de toutes les plateformes visées.
  const elevationDm = new Int16Array(elevBuf);
  const formations = buildFormationViews(defs, deployment.placements);
  return { scenario, terrain, elevationDm, defs, defsById: new Map(defs.map((d) => [d.id, d])), formations };
}
