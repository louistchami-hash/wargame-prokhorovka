import { describe, expect, it } from "vitest";
import { territoryDepth } from "../../src/sim/systems/fields";

describe("profondeur du territoire (teinte au contact)", () => {
  it("vaut 0 au contact et croît vers l'arrière de chaque camp", () => {
    // Une rangée : DE DE DE disputé SU SU, cases de 100 m.
    const t = Uint8Array.from([1, 1, 1, 3, 2, 2]);
    const d = territoryDepth(t, 6, 1, 100);
    expect([...d]).toEqual([300, 200, 100, 0, 100, 200]);
  });
  it("reste infinie sans contact", () => {
    const d = territoryDepth(Uint8Array.from([1, 1, 0, 0]), 4, 1, 100);
    expect(d[0]).toBe(Infinity);
    expect(d[2]).toBe(0);
  });
});
