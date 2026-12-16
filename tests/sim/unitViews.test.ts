import { describe, expect, it } from "vitest";
import type { UnitDef, UnitState } from "../../src/schema";
import { aggregate, buildUnitViews, nearestVisible, visibleUnits } from "../../src/sim/scenario/unitViews";

const def = (id: string, parent: string | null, level: number, extra: Partial<UnitDef> = {}): UnitDef => ({
  id, name: id, shortName: id, side: "SU", designation: "division", sizeSymbol: "XX", level, branch: "rifle", motorized: false,
  originalParentId: parent, isHQ: false, prov: { confidence: "design" }, ...extra,
});
const st = (id: string, x: number, y: number, men: number, morale: number): UnitState => ({
  id, parentId: null, pos: { x, y }, posture: "defend", equipment: { t34: { operational: 2, damaged: 1, inRepair: 0, destroyed: 0 } },
  personnel: { present: men, killed: 0, wounded: 0, missing: 0 }, morale, fatigue: 10, experience: 50, cohesion: 60, disorganization: 0, entrenchment: 0,
  supply: { ammo: 100, fuel: 100, inSupply: true }, command: { distanceToHQ_m: 0, linkQuality: 1, overridesParent: false }, orders: [],
  flags: { inContact: false, encircled: false, broken: false },
});
const defs = [def("a", null, 0), def("a.d", "a", 2), def("a.d.qg", "a.d", 4, { isHQ: true, hqOf: "a.d" }), def("a.d.r", "a.d", 3), def("a.d.r.b1", "a.d.r", 4), def("a.d.r.b2", "a.d.r", 4), def("a.x", "a", 4), def("z", null, 0)];
const states = { "a.d.qg": st("a.d.qg", 0, 0, 100, 80), "a.d.r.b1": st("a.d.r.b1", 100, 0, 300, 60), "a.d.r.b2": st("a.d.r.b2", 300, 0, 100, 40), "a.x": st("a.x", 0, 500, 100, 70) };
const v = buildUnitViews(defs, states);

describe("vues de la hiérarchie", () => {
  it("formation : position du QG, sinon barycentre ; formation sans élément ignorée", () => {
    expect(v.get("a.d")!.pos).toEqual({ x: 0, y: 0 });
    expect(v.get("a.d.r")!.pos).toEqual({ x: 200, y: 0 });
    expect(v.has("z")).toBe(false);
  });
  it("agrégats : sommes et moyennes pondérées par les effectifs", () => {
    const g = aggregate(v.get("a.d")!, states);
    expect(g.equipment["t34"]).toEqual({ operational: 6, damaged: 3, inRepair: 0, destroyed: 0 });
    expect(g.personnel.present).toBe(500);
    expect(g.morale).toBeCloseTo((80 * 100 + 60 * 300 + 40 * 100) / 500, 10);
  });
  it("coupe d'affichage par niveau et formations ouvertes", () => {
    expect(visibleUnits(v, 0)).toEqual(["a"]);
    expect(visibleUnits(v, 2)).toEqual(["a.d", "a.x"]);
    expect(visibleUnits(v, 3)).toEqual(["a.d.qg", "a.d.r", "a.x"]);
    expect(visibleUnits(v, 4)).toEqual(["a.d.qg", "a.d.r.b1", "a.d.r.b2", "a.x"]);
    expect(visibleUnits(v, 2, new Set(["a.d"]))).toEqual(["a.d.qg", "a.d.r", "a.x"]);
  });
  it("ancêtre visible le plus proche", () => {
    expect(nearestVisible(v, "a.d.r.b1", new Set(["a.d", "a"]))).toBe("a.d");
    expect(nearestVisible(v, "a.d.r.b1", new Set())).toBeNull();
  });
});
