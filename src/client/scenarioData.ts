/**
 * Chargement des données du scénario dans le navigateur (fichiers cuits, ordre de bataille, catalogue, organigrammes)
 * et assemblage de l'état initial par les fonctions pures du moteur (sim/scenario). Aucune règle ici.
 * Les fichiers sont validés par schéma avant publication (`npm run validate`, tests) : le client ne fait que des
 * contrôles de cohérence légers, sans Zod, pour rester petit.
 */
import equipmentUrl from "../../data/equipment/equipment.json?url";
import deploymentUrl from "../../data/scenarios/prokhorovka-1943/baked/deployment.json?url";
import elevationUrl from "../../data/scenarios/prokhorovka-1943/baked/elevation.json?url";
import terrainUrl from "../../data/scenarios/prokhorovka-1943/baked/terrain.json?url";
import oobDeUrl from "../../data/scenarios/prokhorovka-1943/oob.de.json?url";
import oobSuUrl from "../../data/scenarios/prokhorovka-1943/oob.su.json?url";
import scenarioUrl from "../../data/scenarios/prokhorovka-1943/scenario.json?url";
import sourcesUrl from "../../data/scenarios/prokhorovka-1943/sources.json?url";
import techSourcesUrl from "../../data/sources.json?url";
import toeUrl from "../../data/toe/toe-1943.json?url";
import type { DeploymentBaked, EquipmentCatalog, OobFile, ScenarioFile, SourcesFile, TerrainData, ToeFile } from "../schema";
import { decodeElevation, type ElevationFileLike } from "../sim/core/elevation";
import { assembleScenario, type AssembledScenario } from "../sim/scenario/assemble";
import { buildUnitViews, type UnitView } from "../sim/scenario/unitViews";

export interface ScenarioData extends AssembledScenario {
  scenario: ScenarioFile;
  terrain: TerrainData;
  elevationDm: Int16Array;
  views: Map<string, UnitView>;
  sources: Map<string, { title: string; url?: string | undefined }>;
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

export async function loadScenarioData(choices?: Record<string, string>): Promise<ScenarioData> {
  const [scenarioJ, terrainJ, deployJ, deJ, suJ, elevJ, eqJ, toeJ, srcJ, techJ] = await Promise.all(
    [scenarioUrl, terrainUrl, deploymentUrl, oobDeUrl, oobSuUrl, elevationUrl, equipmentUrl, toeUrl, sourcesUrl, techSourcesUrl].map(json),
  );
  const scenario = expect<ScenarioFile>(scenarioJ, "scenario", (x) => typeof x.id === "string" && !!x.map);
  const terrain = expect<TerrainData>(terrainJ, "terrain", (x) => Array.isArray(x.features) && !!x.elevation);
  const deployment = expect<DeploymentBaked>(deployJ, "déploiement", (x) => Array.isArray(x.placements));
  const oob = [deJ, suJ].map((o, i) => expect<OobFile>(o, `ordre de bataille ${i ? "SU" : "DE"}`, (x) => Array.isArray(x.defs)));
  const catalog = expect<EquipmentCatalog>(eqJ, "catalogue de matériel", (x) => Array.isArray(x.types));
  const toe = expect<ToeFile>(toeJ, "organigrammes", (x) => Array.isArray(x.templates));
  const e = terrain.elevation;
  const elevFile = expect<ElevationFileLike>(elevJ, "altitude", (x) => x.cols === e.cols && x.rows === e.rows);
  const assembled = assembleScenario({
    scenario,
    oob: oob.map((o) => ({ defs: o.defs, inventories: o.inventories ?? [] })),
    toe: [toe], catalog, placements: deployment.placements, ...(choices ? { choices } : {}),
  });
  const sources = new Map<string, { title: string; url?: string | undefined }>();
  for (const f of [srcJ, techJ] as SourcesFile[]) for (const s of f.sources) sources.set(s.id, { title: s.title, url: s.url });
  return { ...assembled, scenario, terrain, elevationDm: decodeElevation(elevFile), views: buildUnitViews(assembled.defs, assembled.states), sources };
}
