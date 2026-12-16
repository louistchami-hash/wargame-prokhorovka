/** Accès aux fichiers d'un scénario pour les outils Node (lecture, empreinte des sources de cuisson). */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { stateHash } from "../../src/sim/core/hash";
import { LocalProjection } from "../../src/sim/core/geo/projection";
import { DeploymentBaked, DeploymentGeoJson, EquipmentCatalog, OobFile, ScenarioFile, TerrainGeoJson, TerrainTypesFile, ToeFile } from "../../src/schema";
import { assembleScenario, type AssembledScenario } from "../../src/sim/scenario/assemble";

export const DATA_DIR = join(import.meta.dirname, "..", "..", "data");
export const scenarioDir = (id: string): string => join(DATA_DIR, "scenarios", id);

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

export interface ScenarioSources {
  id: string;
  dir: string;
  scenario: ScenarioFile;
  types: TerrainTypesFile;
  terrain: TerrainGeoJson;
  deployment: DeploymentGeoJson;
  projection: LocalProjection;
}

export function loadScenarioSources(id: string): ScenarioSources {
  const dir = scenarioDir(id);
  const scenario = ScenarioFile.parse(readJson(join(dir, "scenario.json")));
  const types = TerrainTypesFile.parse(readJson(join(DATA_DIR, scenario.map.terrainTypes)));
  const terrain = TerrainGeoJson.parse(readJson(join(dir, scenario.map.terrain)));
  const deployPath = join(dir, scenario.map.deployment);
  const deployment = existsSync(deployPath)
    ? DeploymentGeoJson.parse(readJson(deployPath))
    : { type: "FeatureCollection" as const, features: [] };
  return { id, dir, scenario, types, terrain, deployment, projection: new LocalProjection(scenario.map.origin) };
}

/** Version du format cuit : à incrémenter quand bake-terrain change sa sortie. */
export const BAKE_GENERATOR = "bake-terrain/2";

/** Empreinte de tout ce qui détermine la cuisson (hors tuiles d'altitude, identifiées par zoom et emprise). */
export function bakeSourcesHash(src: ScenarioSources): string {
  return stateHash({
    generator: BAKE_GENERATOR,
    map: src.scenario.map,
    types: src.types,
    terrain: src.terrain,
    deployment: src.deployment,
  });
}

/** Scénario assemblé (options, ordre de bataille, état initial), à partir des fichiers du dépôt. */
export function loadAssembled(id: string, choices?: Record<string, string>): AssembledScenario & { scenario: ScenarioFile } {
  const dir = scenarioDir(id);
  const scenario = ScenarioFile.parse(readJson(join(dir, "scenario.json")));
  const oob = ["de", "su"].map((s) => OobFile.parse(readJson(join(dir, `oob.${s}.json`))));
  const toe = [ToeFile.parse(readJson(join(DATA_DIR, "toe", "toe-1943.json")))];
  const catalog = EquipmentCatalog.parse(readJson(join(DATA_DIR, "equipment", "equipment.json")));
  const deployment = DeploymentBaked.parse(readJson(join(dir, scenario.map.baked, "deployment.json")));
  return { scenario, ...assembleScenario({ scenario, oob, toe, catalog, placements: deployment.placements, ...(choices ? { choices } : {}) }) };
}
