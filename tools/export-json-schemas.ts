/**
 * `npm run schemas` : exporte les schémas Zod en JSON Schema dans schemas/, pour l'autocomplétion
 * lors de l'édition des fichiers de données (champ "$schema").
 * Les règles écrites en code (refine) n'y figurent pas : `npm run validate` reste la référence.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { DeploymentGeoJson, EquipmentCatalog, ToeFile, OobFile, ScenarioFile, SourcesFile, TerrainGeoJson, TerrainTypesFile } from "../src/schema";

const outDir = join(import.meta.dirname, "..", "schemas");
mkdirSync(outDir, { recursive: true });
const all: Record<string, z.ZodType> = {
  sources: SourcesFile, scenario: ScenarioFile, oob: OobFile, equipment: EquipmentCatalog,
  "terrain-types": TerrainTypesFile, terrain: TerrainGeoJson, deployment: DeploymentGeoJson, toe: ToeFile,
};
for (const [name, schema] of Object.entries(all)) {
  const json = z.toJSONSchema(schema, { unrepresentable: "any", io: "input" });
  writeFileSync(join(outDir, `${name}.schema.json`), JSON.stringify(json, null, 2) + "\n");
  console.log(`schemas/${name}.schema.json`);
}
