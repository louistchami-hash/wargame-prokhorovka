/**
 * Territoire et zones affichées (C §12 révisé, maquettes validées le 2026-12-16). Provisoire jusqu'à la carte d'influence
 * et la ligne de front automatique du jalon 5 : même principe (influence des forces, atténuée par le terrain).
 * Paramètres de design.
 */
import type { EquipmentType, UnitDef, UnitState } from "../../schema";
import type { UnitView } from "../scenario/unitViews";
import { influenceWeight, KernelCache, makeGrid, barrierMask, partitionZones, territory, type Grid, type ZoneField } from "./fields";
import type { TerrainData } from "../../schema";

const ARMORED = new Set(["tank", "commandTank", "assaultGun", "tankDestroyer"]);

/** Largeur des noyaux et seuils (design) : territoire, puis zones par échelon affiché. */
export const INFLUENCE = {
  territory: { cell: 200, sigma: 1500, threshold: 0.35, dominance: 2.2 },
  /** Même largeur de noyau à tous les échelons (calculé une fois par position) ; seul le seuil change. */
  zones: { 1: { sigma: 650, threshold: 2.0 }, 2: { sigma: 650, threshold: 1.3 }, 3: { sigma: 650, threshold: 1.0 }, 4: { sigma: 650, threshold: 0.5 } } as Record<number, { sigma: number; threshold: number }>,
};

export class InfluenceModel {
  readonly zoneGrid: Grid;
  readonly territoryGrid: Grid;
  private readonly zoneKernels: KernelCache;
  private readonly terrKernels: KernelCache;

  constructor(
    terrain: Pick<TerrainData, "bounds" | "features">, zoneGrid: Grid, private readonly zoneBarriers: Uint8Array,
    private readonly defsById: ReadonlyMap<string, UnitDef>, private readonly catalog: ReadonlyMap<string, EquipmentType>,
  ) {
    this.zoneGrid = zoneGrid;
    this.zoneKernels = new KernelCache(zoneGrid, zoneBarriers);
    this.territoryGrid = makeGrid(terrain.bounds, INFLUENCE.territory.cell);
    this.terrKernels = new KernelCache(this.territoryGrid, barrierMask(this.territoryGrid, terrain));
  }

  private items(ids: readonly string[], units: Readonly<Record<string, UnitState>>): { id: string; pos: { x: number; y: number }; w: number }[] {
    const armored = (e: string): boolean => ARMORED.has(this.catalog.get(e)?.category ?? "");
    return [...ids].sort().filter((id) => units[id]?.pos).map((id) => ({ id, pos: units[id]!.pos!, w: influenceWeight(units[id]!, armored) }));
  }

  /** Territoire : 1 = DE, 2 = SU, 3 = disputé, 0 = neutre, sur la grille `territoryGrid`. */
  territory(units: Readonly<Record<string, UnitState>>): Uint8Array {
    const p = INFLUENCE.territory;
    const ids = Object.keys(units);
    const de = this.terrKernels.field(this.items(ids.filter((id) => this.defsById.get(id)?.side === "DE"), units), p.sigma);
    const su = this.terrKernels.field(this.items(ids.filter((id) => this.defsById.get(id)?.side === "SU"), units), p.sigma);
    return territory(de, su, p.threshold, p.dominance);
  }

  /** Zones des unités données (partage de l'espace dans chaque camp, sans superposition). */
  zones(unitIds: readonly string[], views: ReadonlyMap<string, UnitView>, units: Readonly<Record<string, UnitState>>, level: number, only?: ReadonlySet<string>): ZoneField[] {
    const p = INFLUENCE.zones[Math.max(1, Math.min(4, level))]!;
    const list = [...unitIds].sort().map((id) => {
      const v = views.get(id)!;
      const field = this.zoneKernels.field(this.items(v.leaves, units), p.sigma);
      // La rivière elle-même n'appartient à aucune zone : le contour s'arrête sur la berge.
      for (let i = 0; i < field.length; i++) if (this.zoneBarriers[i] === 2) field[i] = 0;
      return { id, side: v.def.side, field };
    });
    return partitionZones(this.zoneGrid, list, p.threshold, only);
  }
}
