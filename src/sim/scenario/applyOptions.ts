/**
 * Application des options de scénario (choix entre sources divergentes, renforts optionnels) à l'ordre de bataille.
 * Pure : renvoie des copies.
 */
import type { Inventory, OobPatch, ScenarioOption, UnitDef } from "../../schema";

export interface OobData { defs: UnitDef[]; inventories: Inventory[] }

/** Choix effectifs : ceux demandés, sinon la valeur par défaut de chaque option. */
export function resolveChoices(options: readonly ScenarioOption[], requested: Readonly<Record<string, string>> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const o of options) {
    const want = requested[o.id];
    out[o.id] = want && o.choices.some((c) => c.id === want) ? want : o.default;
  }
  return out;
}

export function applyOptions(oob: OobData, options: readonly ScenarioOption[], choices: Readonly<Record<string, string>>): OobData {
  const patches: OobPatch[] = [];
  for (const o of options) {
    const c = o.choices.find((x) => x.id === choices[o.id]) ?? o.choices.find((x) => x.id === o.default);
    if (c) patches.push(...c.patches);
  }
  let defs = oob.defs.map((d) => ({ ...d }));
  let inventories = oob.inventories.map((i) => ({ ...i, equipment: { ...i.equipment }, ...(i.inRepair ? { inRepair: { ...i.inRepair } } : {}) }));
  for (const p of patches) {
    switch (p.op) {
      case "setInventory": {
        const inv = inventories.find((i) => i.unit === p.unit && p.equipment in i.equipment);
        if (!inv) throw new Error(`option : aucun inventaire de ${p.equipment} pour ${p.unit}`);
        inv.equipment[p.equipment] = p.value;
        break;
      }
      case "removeUnit": {
        // L'unité et toute sa descendance.
        const gone = new Set([p.unit]);
        let grew = true;
        while (grew) {
          grew = false;
          for (const d of defs) if (d.originalParentId && gone.has(d.originalParentId) && !gone.has(d.id)) { gone.add(d.id); grew = true; }
        }
        defs = defs.filter((d) => !gone.has(d.id));
        inventories = inventories.filter((i) => !gone.has(i.unit));
        break;
      }
      case "addUnit":
        if (p.def) defs.push({ ...p.def });
        break;
      case "setEquipment":
        throw new Error("option setEquipment : non utilisée dans ce scénario (préférer setInventory)");
    }
  }
  return { defs, inventories };
}
