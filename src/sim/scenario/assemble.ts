/**
 * Assemblage du scénario prêt à jouer à partir des fichiers de données (déjà validés) :
 * options → ordre de bataille → état initial des éléments manœuvrables. Commun au client, au moteur et aux tests.
 */
import type { EquipmentCatalog, EquipmentType, Inventory, OobFile, ScenarioFile, ToeFile, UnitDef, UnitState } from "../../schema";
import { applyOptions, resolveChoices } from "./applyOptions";
import { updateCommandLinks } from "../systems/command";
import { deployInitialFronts } from "../systems/front";
import { buildInitialState, type Placement } from "./buildInitialState";

export interface ScenarioInputs {
  scenario: ScenarioFile;
  oob: readonly Pick<OobFile, "defs" | "inventories">[];
  toe: readonly Pick<ToeFile, "templates">[];
  catalog: Pick<EquipmentCatalog, "types" | "rangeBands">;
  placements: readonly Placement[];
  choices?: Readonly<Record<string, string>>;
}

export interface AssembledScenario {
  choices: Record<string, string>;
  defs: UnitDef[];
  defsById: Map<string, UnitDef>;
  inventories: Inventory[];
  states: Record<string, UnitState>;
  catalog: Map<string, EquipmentType>;
  notes: string[];
}

export function assembleScenario(input: ScenarioInputs): AssembledScenario {
  const choices = resolveChoices(input.scenario.options, input.choices);
  const { defs, inventories } = applyOptions(
    { defs: input.oob.flatMap((o) => o.defs), inventories: input.oob.flatMap((o) => o.inventories ?? []) },
    input.scenario.options, choices,
  );
  const present = new Set(defs.map((d) => d.id));
  const catalogMap = new Map(input.catalog.types.map((t) => [t.id, t]));
  const { states, notes } = buildInitialState({
    scenario: input.scenario,
    defs,
    inventories,
    toe: input.toe.flatMap((t) => t.templates),
    placements: input.placements.filter((p) => present.has(p.unit)),
    categoryOf: (id) => catalogMap.get(id)?.category,
  });
  const defsById = new Map(defs.map((d) => [d.id, d]));
  // Fronts et caps de départ, liens au QG (C §5.3, §6).
  deployInitialFronts(states, defsById, input.scenario.scale.levels);
  updateCommandLinks(states, defsById, input.scenario.scale.levels);
  return { choices, defs, defsById, inventories, states, catalog: catalogMap, notes };
}
