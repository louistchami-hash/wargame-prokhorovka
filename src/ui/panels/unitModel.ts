/**
 * Données affichées par le panneau d'unité, calculées par les fonctions pures du moteur (agrégats, valeur de combat).
 * Aucune règle de jeu ici : seulement de la mise en forme.
 */
import type { EquipmentType, EquipStock, Inventory, Posture, Provenance, ScenarioFile, UnitDef, UnitState } from "../../schema";
import { aggregate, type Aggregate, type UnitView } from "../../sim/scenario/unitViews";
import { conditionFactor, equipmentValue, type CombatValue } from "../../sim/systems/combatValue";

export interface PanelData {
  scenario: ScenarioFile;
  views: ReadonlyMap<string, UnitView>;
  states: Readonly<Record<string, UnitState>>;
  defsById: ReadonlyMap<string, UnitDef>;
  catalog: ReadonlyMap<string, EquipmentType>;
  inventories: readonly Inventory[];
  sources: ReadonlyMap<string, { title: string; url?: string | undefined }>;
}

export const POSTURE_FR: Record<Posture, string> = {
  attack: "attaque", advance: "progression", defend: "défense", holdFirm: "tenir sur place", delay: "freinage",
  withdraw: "repli", reserve: "réserve", march: "marche",
};

export const DESIGNATION_FR: Record<UnitDef["designation"], string> = {
  army: "armée", corps: "corps", tankCorps: "corps blindé", mechCorps: "corps mécanisé", rifleCorps: "corps de fusiliers",
  division: "division", regiment: "régiment", brigade: "brigade", battalion: "bataillon", abteilung: "groupe (Abteilung)",
  detachment: "détachement", company: "compagnie",
};

export const SIDE_FR: Record<string, string> = { DE: "allemand", SU: "soviétique" };

export const CONFIDENCE_FR: Record<Provenance["confidence"], string> = {
  A: "archives", B: "synthèse publiée", C: "estimation", design: "paramètre de jeu",
};

const ARMOR_CATS = new Set(["tank", "commandTank", "assaultGun", "tankDestroyer"]);

export interface EquipRow { id: string; name: string; shortName: string; stock: EquipStock }
export interface EquipGroup { label: string; rows: EquipRow[]; total: EquipStock }

export interface UnitSummary {
  view: UnitView;
  agg: Aggregate;
  cv: CombatValue;
  /** Valeur de combat × état (moral, cohésion, fatigue, munitions). */
  effective: number;
  factor: number;
  armorCount: number;
  groups: EquipGroup[];
  postures: { posture: Posture; n: number }[];
  inSupply: number;
}

const zero = (): EquipStock => ({ operational: 0, damaged: 0, inRepair: 0, destroyed: 0 });

export function summarize(id: string, d: PanelData): UnitSummary {
  const view = d.views.get(id)!;
  const agg = aggregate(view, d.states);
  const cv = equipmentValue(agg.equipment, d.catalog);
  const factor = conditionFactor({ morale: agg.morale, cohesion: agg.cohesion, fatigue: agg.fatigue, supply: { ammo: agg.ammo } });
  // Matériel groupé par libellé du catalogue, dans l'ordre du catalogue.
  const order = new Map([...d.catalog.keys()].map((k, i) => [k, i] as const));
  const ids = Object.keys(agg.equipment).filter((e) => {
    const s = agg.equipment[e]!;
    return s.operational + s.damaged + s.inRepair + s.destroyed > 0;
  }).sort((a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9) || (a < b ? -1 : 1));
  const groups: EquipGroup[] = [];
  let armorCount = 0;
  for (const e of ids) {
    const t = d.catalog.get(e);
    const label = t?.group ?? "Autres";
    let g = groups.find((x) => x.label === label);
    if (!g) { g = { label, rows: [], total: zero() }; groups.push(g); }
    const s = agg.equipment[e]!;
    g.rows.push({ id: e, name: t?.name ?? e, shortName: t?.shortName ?? e, stock: s });
    g.total.operational += s.operational; g.total.damaged += s.damaged; g.total.inRepair += s.inRepair; g.total.destroyed += s.destroyed;
    if (t && ARMOR_CATS.has(t.category)) armorCount += s.operational;
  }
  const pc = new Map<Posture, number>();
  let inSupply = 0;
  for (const l of view.leaves) {
    const s = d.states[l];
    if (!s) continue;
    pc.set(s.posture, (pc.get(s.posture) ?? 0) + 1);
    if (s.supply.inSupply) inSupply++;
  }
  const postures = [...pc].map(([posture, n]) => ({ posture, n })).sort((a, b) => b.n - a.n);
  return { view, agg, cv, effective: cv.total * factor, factor, armorCount, groups, postures, inSupply };
}

/** Inventaires constatés qui concernent l'unité : le sien, ceux de ses ancêtres et ceux de ses subordonnés. */
export function inventoriesFor(id: string, d: PanelData): Inventory[] {
  const v = d.views.get(id)!;
  const related = new Set([id, ...v.ancestors]);
  const leaves = new Set(v.leaves);
  return d.inventories.filter((inv) => {
    if (related.has(inv.unit)) return true;
    const iv = d.views.get(inv.unit);
    return !!iv && iv.leaves.some((l) => leaves.has(l));
  });
}

/** Division (niveau 2) de l'unité, pour lire l'usure et l'état fixés par le scénario. */
export function divisionOf(id: string, d: PanelData): UnitDef | null {
  let u = d.defsById.get(id);
  while (u && u.level > 2 && u.originalParentId) u = d.defsById.get(u.originalParentId);
  return u && u.level === 2 ? u : null;
}

export function attritionFor(id: string, d: PanelData): { value: number; prov: Provenance } | null {
  const u = d.defsById.get(id);
  if (!u) return null;
  const cfg = d.scenario.sides[u.side];
  const div = divisionOf(id, d);
  const byDiv = div ? cfg?.attritionByDivision?.[div.id] : undefined;
  const a = byDiv ?? cfg?.attritionDefault;
  if (!a) return null;
  const { value, ...prov } = a;
  return { value, prov: prov as Provenance };
}

export function conditionProvFor(id: string, d: PanelData): Provenance | null {
  const u = d.defsById.get(id);
  if (!u) return null;
  const cfg = d.scenario.sides[u.side];
  const div = divisionOf(id, d);
  return (div && cfg?.conditionByDivision?.[div.id]?.prov) || cfg?.conditionDefault?.prov || null;
}

export const fmt = (n: number, digits = 0): string => n.toLocaleString("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: digits });
