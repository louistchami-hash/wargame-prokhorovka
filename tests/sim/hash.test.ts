import { describe, expect, it } from "vitest";
import { canonicalize, hash64, stateHash } from "../../src/sim/core/hash";

describe("empreinte d'état", () => {
  it("ne dépend pas de l'ordre des clés", () => {
    expect(stateHash({ a: 1, b: { c: [1, 2], d: "x" } })).toBe(stateHash({ b: { d: "x", c: [1, 2] }, a: 1 }));
  });
  it("distingue les valeurs proches", () => {
    expect(stateHash({ a: 0.1 + 0.2 })).not.toBe(stateHash({ a: 0.3 }));
    expect(stateHash([1, 2])).not.toBe(stateHash([2, 1]));
    expect(stateHash({ a: 0 })).not.toBe(stateHash({ a: -0 }));
  });
  it("gère les tableaux typés et ignore les champs undefined", () => {
    expect(canonicalize({ g: new Int8Array([1, -2]), u: undefined })).toBe('{"g":Int8Array[1,-2]}');
  });
  it("refuse Map et Set (ordre non garanti)", () => {
    expect(() => canonicalize({ m: new Map() })).toThrow();
  });
  it("est figée", () => {
    expect(hash64("")).toMatch(/^[0-9a-f]{16}$/);
    expect(stateHash({ turn: 1, seed: 42 })).toMatchSnapshot();
  });
});
