import { describe, expect, it } from "vitest";
import type { UnitDef } from "../../src/schema";
import { buildFormationViews } from "../../src/sim/scenario/formationView";

const def = (id: string, parent: string | null, level: number): UnitDef => ({
  id, name: id, shortName: id, side: "SU", designation: "division", sizeSymbol: "XX", level, branch: "rifle", motorized: false,
  originalParentId: parent, isHQ: false, prov: { confidence: "design" },
});

describe("vue des formations", () => {
  const defs = [def("a", null, 0), def("a.c", "a", 1), def("a.c.d1", "a.c", 2), def("a.c.d2", "a.c", 2), def("a.e", "a", 2), def("z", null, 0)];
  const pl = [
    { unit: "a.c.d1", pos: { x: 0, y: 0 }, prov: { confidence: "C" as const, note: "x" } },
    { unit: "a.c.d2", pos: { x: 100, y: 0 }, prov: { confidence: "C" as const, note: "x" } },
    { unit: "a.e", pos: { x: 50, y: 300 }, prov: { confidence: "C" as const, note: "x" } },
  ];
  const v = buildFormationViews(defs, pl);
  const get = (id: string) => v.find((x) => x.def.id === id);
  it("QG placé → sa position ; sinon barycentre des subordonnés", () => {
    expect(get("a.c")!.pos).toEqual({ x: 50, y: 0 });
    expect(get("a")!.pos).toEqual({ x: 50, y: 150 });
    expect(get("a")!.posProv.confidence).toBe("C");
  });
  it("une formation sans aucune position n'est pas affichée", () => {
    expect(get("z")).toBeUndefined();
  });
  it("chemin hiérarchique et racines", () => {
    expect(get("a.c.d2")!.path).toEqual(["a", "a.c", "a.c.d2"]);
    expect(get("a")!.isRoot).toBe(true);
    expect(get("a.e")!.isRoot).toBe(false);
  });
  it("ne dépend pas de l'ordre des données", () => {
    expect(buildFormationViews([...defs].reverse(), [...pl].reverse())).toEqual(v);
  });
});
