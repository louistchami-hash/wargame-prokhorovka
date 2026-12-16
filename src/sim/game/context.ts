/**
 * Contexte de simulation : données fixes de la partie (hiérarchie, catalogue, échelle, terrain) et grilles de coût
 * construites à la demande, une par classe de mobilité. Pur et déterministe.
 */
import type { EquipmentType, MobilityClass, ScenarioFile, TerrainData, UnitDef, UnitState } from "../../schema";
import type { UnitView } from "../scenario/unitViews";
import { buildCostGrid, type CostGrid } from "../systems/costGrid";
import { unitMobility } from "../systems/mobility";

export interface SimContext {
  scenario: Pick<ScenarioFile, "scale">;
  terrain: Pick<TerrainData, "bounds" | "types" | "defaultArea" | "features">;
  defsById: ReadonlyMap<string, UnitDef>;
  /** Hiérarchie (enfants, ancêtres, éléments) : la structure ne change pas en cours de partie à ce jalon. */
  views: ReadonlyMap<string, UnitView>;
  catalog: ReadonlyMap<string, EquipmentType>;
  grid(mobility: MobilityClass): CostGrid;
  mobilityOf(id: string, s: UnitState): MobilityClass;
}

export function createContext(input: Omit<SimContext, "grid" | "mobilityOf">): SimContext {
  const grids = new Map<MobilityClass, CostGrid>();
  const rates = input.scenario.scale.marchRate_kmh.rates;
  const cell = input.scenario.scale.gridCell_m;
  return {
    ...input,
    grid(m) {
      let g = grids.get(m);
      if (!g) {
        g = buildCostGrid(input.terrain, m, rates[m] ?? { road: 4, offroad: 3 }, cell);
        grids.set(m, g);
      }
      return g;
    },
    mobilityOf(id, s) {
      return unitMobility(input.defsById.get(id)!, s, input.catalog);
    },
  };
}
