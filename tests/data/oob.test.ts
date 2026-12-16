import { describe, expect, it } from "vitest";
import type { UnitState } from "../../src/schema";
import { largestRemainder } from "../../src/sim/scenario/buildInitialState";
import { antiTankPower, equipmentValue } from "../../src/sim/systems/combatValue";
import { loadAssembled } from "../../tools/lib/scenario-files";

const base = loadAssembled("prokhorovka-1943");
const sumUnder = (states: Record<string, UnitState>, defs: Map<string, { originalParentId: string | null }>, root: string, e: string, field: "operational" | "inRepair" = "operational"): number => {
  let n = 0;
  for (const s of Object.values(states)) {
    let p: string | null = s.id;
    while (p && p !== root) p = defs.get(p)?.originalParentId ?? null;
    if (p === root) n += s.equipment[e]?.[field] ?? 0;
  }
  return n;
};

describe("répartition (plus forts restes)", () => {
  it("conserve le total et départage par identifiant", () => {
    const r = largestRemainder(10, [{ id: "b", w: 1 }, { id: "a", w: 1 }, { id: "c", w: 1 }]);
    expect([...r.values()].reduce((s, x) => s + x, 0)).toBe(10);
    expect(r.get("a")).toBe(4);
    expect(largestRemainder(5, [{ id: "a", w: 0 }]).get("a")).toBe(0);
  });
});

describe("ordre de bataille assemblé", () => {
  it("tous les inventaires sont conservés après répartition", () => {
    for (const inv of base.inventories) {
      for (const [e, n] of Object.entries(inv.equipment)) expect(sumUnder(base.states, base.defsById, inv.unit, e), `${inv.unit} ${e}`).toBe(n);
      for (const [e, n] of Object.entries(inv.inRepair ?? {})) expect(sumUnder(base.states, base.defsById, inv.unit, e, "inRepair"), `${inv.unit} ${e} (réparation)`).toBe(n);
    }
  });

  it("LSSAH : les 47 Pz IV au II./SS-Pz.Rgt 1, dont les compagnies font 47 ; les 4 Tiger à la 13e compagnie", () => {
    expect(base.states["de.lssah.pzr1.ii"]!.equipment["pz4_long"]!.operational).toBe(47);
    const comp = base.defsById.get("de.lssah.pzr1.ii")!.companies!;
    expect(comp.reduce((s, c) => s + (c.equipment["pz4_long"] ?? 0), 0)).toBe(47);
    expect(base.states["de.lssah.pzr1.13"]!.equipment["tiger1"]!.operational).toBe(4);
    expect(base.states["de.lssah.pzr1.13"]!.equipment["tiger1"]!.inRepair).toBe(9);
  });

  it("totaux de blindés de D §3.1 (chars seuls) : LSSAH 56, Das Reich 61, Totenkopf 94", () => {
    const tanks = (div: string): number => ["pz3_short", "pz3_long", "pz4_short", "pz4_long", "tiger1", "t34_captured"].reduce((s, e) => s + sumUnder(base.states, base.defsById, div, e), 0);
    expect(tanks("de.lssah")).toBe(56);
    expect(tanks("de.dasreich")).toBe(61);
    expect(tanks("de.totenkopf")).toBe(94);
  });

  it("18e Corps blindé : 68 T-34, 58 T-70, 18 Churchill ; renforts absents par défaut", () => {
    expect(sumUnder(base.states, base.defsById, "su.18tk", "t34")).toBe(68);
    expect(sumUnder(base.states, base.defsById, "su.18tk", "t70")).toBe(58);
    expect(sumUnder(base.states, base.defsById, "su.18tk", "churchill")).toBe(18);
    expect(base.defsById.has("su.18tk.renforts")).toBe(false);
  });

  it("options : 232 chars allemands, 11 Tiger, 81 chars au 2e Corps blindé, renforts du 18e Corps", () => {
    const alt = loadAssembled("prokhorovka-1943", { "inventaire-allemand": "registres-232", "totenkopf-tiger": "11", "2tk-blindes": "81", "18tk-renforts": "midi" });
    const tanks = ["pz3_short", "pz3_long", "pz4_short", "pz4_long", "tiger1", "t34_captured"];
    const total = ["de.lssah", "de.dasreich", "de.totenkopf"].reduce((s, d) => s + tanks.reduce((x, e) => x + sumUnder(alt.states, alt.defsById, d, e), 0), 0);
    expect(total).toBe(232 + 1); // 232 chars (registres du corps) + 1 Tiger (option « 11 Tiger »)
    expect(sumUnder(alt.states, alt.defsById, "de.totenkopf", "tiger1")).toBe(11);
    expect(sumUnder(alt.states, alt.defsById, "su.2tk", "t34") + sumUnder(alt.states, alt.defsById, "su.2tk", "t70")).toBe(81);
    expect(alt.states["su.18tk.renforts"]!.equipment["t34"]!.operational).toBe(26);
  });

  it("chaque élément manœuvrable a une position dans l'emprise et un effectif", () => {
    const ext = base.scenario.map.extent_m;
    expect(Object.keys(base.states).length).toBeGreaterThan(250);
    for (const s of Object.values(base.states)) {
      expect(s.pos, s.id).toBeDefined();
      expect(s.pos!.x).toBeGreaterThan(ext.minX);
      expect(s.pos!.x).toBeLessThan(ext.maxX);
      expect(s.pos!.y).toBeGreaterThan(ext.minY);
      expect(s.pos!.y).toBeLessThan(ext.maxY);
      expect(s.personnel.present, s.id).toBeGreaterThan(0);
    }
    expect(base.notes.filter((n) => n.includes("aucune position"))).toEqual([]);
  });

  it("l'usure réduit les effectifs théoriques (52e Division de fusiliers de la Garde : 60 %)", () => {
    const b = base.states["su.52gvsd.r151.b1"]!;
    expect(b.personnel.present).toBe(Math.floor(680 * 0.4 + 0.5));
  });

  it("est déterministe et indépendant de l'ordre des données", () => {
    const again = loadAssembled("prokhorovka-1943");
    expect(again.states).toEqual(base.states);
  });
});

describe("valeur de combat", () => {
  it("hiérarchie des chars : Tiger > Pz IV lang > T-34 > T-70", () => {
    const v = (id: string): number => equipmentValue({ [id]: { operational: 1, damaged: 0, inRepair: 0, destroyed: 0 } }, base.catalog).armor;
    expect(v("tiger1")).toBeGreaterThan(v("pz4_long"));
    expect(v("pz4_long")).toBeGreaterThan(v("t34"));
    expect(v("t34")).toBeGreaterThan(v("t70"));
    expect(antiTankPower(base.catalog.get("pak40")!)).toBeGreaterThan(antiTankPower(base.catalog.get("at45")!));
  });
  it("une division a une valeur positive dans les quatre catégories", () => {
    const merged: Record<string, { operational: number; damaged: number; inRepair: number; destroyed: number }> = {};
    for (const s of Object.values(base.states)) {
      if (!s.id.startsWith("de.lssah.")) continue;
      for (const [e, st] of Object.entries(s.equipment)) merged[e] = { operational: (merged[e]?.operational ?? 0) + st.operational, damaged: 0, inRepair: 0, destroyed: 0 };
    }
    const cv = equipmentValue(merged, base.catalog);
    for (const k of ["armor", "antitank", "infantry", "artillery"] as const) expect(cv[k], k).toBeGreaterThan(0);
  });
});
