/**
 * Contexte de simulation : données fixes de la partie (hiérarchie, catalogue, échelle, terrain) et grilles de coût
 * construites à la demande, une par classe de mobilité. Pur et déterministe.
 */
import type { Echelons, EquipmentType, MobilityClass, ScenarioFile, TerrainData, UnitDef, UnitState, Vec2 } from "../../schema";
import type { UnitView } from "../scenario/unitViews";
import { buildCostGrid, coverGrid, type CostGrid } from "../systems/costGrid";
import { barrierMask, makeGrid, type Grid } from "../systems/fields";
import { unitMobility } from "../systems/mobility";

export interface SimContext {
  scenario: Pick<ScenarioFile, "scale"> & Partial<Pick<ScenarioFile, "sides" | "clock">>;
  terrain: Pick<TerrainData, "bounds" | "types" | "defaultArea" | "features">;
  defsById: ReadonlyMap<string, UnitDef>;
  /** Hiérarchie (enfants, ancêtres, éléments) : la structure ne change pas en cours de partie à ce jalon. */
  views: ReadonlyMap<string, UnitView>;
  catalog: ReadonlyMap<string, EquipmentType>;
  grid(mobility: MobilityClass): CostGrid;
  mobilityOf(id: string, s: UnitState): MobilityClass;
  /** Grille des zones et du territoire (100 m) et ses barrières naturelles (Psel, ravins). */
  zoneGrid: Grid;
  zoneBarriers: Uint8Array;
  /** Doctrine des camps (parts des échelons, design). */
  doctrine?: Readonly<Record<string, { defend: Echelons; attack: Echelons; initiative?: "none" | "limited" | "broad"; initiativeRadius_m?: number }>>;
  /** Dissimulation du terrain (0..1) en un point (grille de 50 m, zones de terrain). */
  concealment(p: Vec2): number;
}

/** Pas de la grille des zones (design). */
export const ZONE_CELL_M = 100;

export function createContext(input: Omit<SimContext, "grid" | "mobilityOf" | "zoneGrid" | "zoneBarriers" | "doctrine" | "concealment">): SimContext {
  const zoneGrid = makeGrid(input.terrain.bounds, ZONE_CELL_M);
  const zoneBarriers = barrierMask(zoneGrid, input.terrain);
  const grids = new Map<MobilityClass, CostGrid>();
  const rates = input.scenario.scale.marchRate_kmh.rates;
  const cell = input.scenario.scale.gridCell_m;
  const doctrine: Record<string, { defend: Echelons; attack: Echelons; initiative?: "none" | "limited" | "broad"; initiativeRadius_m?: number }> = {};
  let cover: { g: ReturnType<typeof coverGrid>; } | null = null;
  for (const [side, cfg] of Object.entries(input.scenario.sides ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) if (cfg.doctrine) doctrine[side] = cfg.doctrine;
  return {
    ...input,
    doctrine,
    zoneGrid,
    zoneBarriers,
    grid(m) {
      let g = grids.get(m);
      if (!g) {
        g = buildCostGrid(input.terrain, m, rates[m] ?? { road: 4, offroad: 3 }, cell);
        grids.set(m, g);
      }
      return g;
    },
    concealment(p) {
      cover ??= { g: coverGrid(input.terrain, cell) };
      const g = cover.g;
      const c = Math.floor((p.x - g.minX) / g.cell), r = Math.floor((p.y - g.minY) / g.cell);
      if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return 0;
      return g.data[r * g.cols + c]!;
    },
    mobilityOf(id, s) {
      return unitMobility(input.defsById.get(id)!, s, input.catalog);
    },
  };
}
