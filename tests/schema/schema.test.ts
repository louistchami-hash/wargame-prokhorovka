import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Condition, EquipmentCatalog, OobFile, Order, Provenance, ScenarioFile, SourcesFile } from "../../src/schema";
import { validateDataDir } from "../../tools/lib/validate";

const root = join(import.meta.dirname, "..", "..");
const readJson = (p: string): unknown => JSON.parse(readFileSync(join(root, p), "utf8"));

describe("provenance", () => {
  it("accepte A/B avec source, C avec note, design seul", () => {
    expect(Provenance.safeParse({ confidence: "A", source: ["x"] }).success).toBe(true);
    expect(Provenance.safeParse({ confidence: "C", note: "estimé" }).success).toBe(true);
    expect(Provenance.safeParse({ confidence: "design" }).success).toBe(true);
  });
  it("refuse C sans note, A ou B sans source, champs inconnus", () => {
    expect(Provenance.safeParse({ confidence: "C" }).success).toBe(false);
    expect(Provenance.safeParse({ confidence: "A" }).success).toBe(false);
    expect(Provenance.safeParse({ confidence: "B", note: "x" }).success).toBe(false);
    expect(Provenance.safeParse({ confidence: "design", foo: 1 }).success).toBe(false);
    expect(Provenance.safeParse({ confidence: "D" }).success).toBe(false);
  });
});

describe("exemples JSON", () => {
  it("le catalogue de matériel d'exemple est valide", () => {
    const r = EquipmentCatalog.safeParse(readJson("tests/fixtures/example-equipment.json"));
    expect(r.success, r.success ? "" : JSON.stringify(r.error.issues, null, 1)).toBe(true);
  });
  it("le catalogue détecte un nombre de tranches incohérent", () => {
    const bad = structuredClone(readJson("tests/fixtures/example-equipment.json")) as { types: { antiPersonnel: { value: number[] } }[] };
    bad.types[0]!.antiPersonnel.value = [1, 2];
    expect(EquipmentCatalog.safeParse(bad).success).toBe(false);
  });
  it("l'ordre de bataille d'exemple est valide", () => {
    const r = OobFile.safeParse(readJson("tests/fixtures/example-oob.json"));
    expect(r.success, r.success ? "" : JSON.stringify(r.error.issues, null, 1)).toBe(true);
  });
  it("ordres : conditions imbriquées, annulation conditionnelle", () => {
    const o = {
      id: "o1", side: "DE", target: "de.lssah", issuedAt: 0, kind: "attack",
      axis: [{ x: 0, y: 0 }, { x: 1000, y: 2000 }], intensity: "normal",
      start: { type: "and", of: [{ type: "atTime", minute: 210 }, { type: "orderComplete", orderId: "o0" }] },
      abort: { when: { type: "lossesExceed", pct: 30 }, then: { kind: "posture", posture: "withdraw", localCounterattack: false } },
    };
    expect(Order.safeParse(o).success).toBe(true);
    expect(Order.safeParse({ ...o, kind: "teleport" }).success).toBe(false);
    expect(Condition.safeParse({ type: "or", of: [] }).success).toBe(false);
  });
});

describe("données du dépôt", () => {
  it("scenario.json et sources.json sont valides", () => {
    const r = ScenarioFile.safeParse(readJson("data/scenarios/prokhorovka-1943/scenario.json"));
    expect(r.success, r.success ? "" : JSON.stringify(r.error.issues)).toBe(true);
    expect(ScenarioFile.safeParse(readJson("data/scenarios/prokhorovka-1943/scenario.json")).success).toBe(true);
    expect(SourcesFile.safeParse(readJson("data/scenarios/prokhorovka-1943/sources.json")).success).toBe(true);
  });
  it("npm run validate ne trouve aucune erreur", () => {
    const rep = validateDataDir(join(root, "data"));
    expect(rep.files.length).toBeGreaterThan(0);
    expect(rep.files.filter((f) => !f.ok).map((f) => [f.file, f.errors])).toEqual([]);
  });
  it("la partie couvre 05:00 → 22:00 heure de Moscou", () => {
    const s = ScenarioFile.parse(readJson("data/scenarios/prokhorovka-1943/scenario.json"));
    const msk = s.clock.zones.find((z) => z.id === "MSK")!;
    const startMin = (((Date.parse(s.clock.startUTC) / 60000 + msk.utcOffset_min) % 1440) + 1440) % 1440; // date < 1970 : modulo négatif
    expect(startMin).toBe(5 * 60);
    expect(startMin + s.clock.turns * s.clock.turnDuration_min).toBe(22 * 60);
  });
});

describe("outil de validation", () => {
  it("détecte une source inconnue, un fichier inconnu et un JSON invalide", () => {
    const dir = mkdtempSync(join(tmpdir(), "wg-val-"));
    mkdirSync(join(dir, "s"));
    writeFileSync(join(dir, "s", "sources.json"), JSON.stringify({ sources: [{ id: "ok", kind: "web", title: "t", status: "consulted" }] }));
    const oob = readJson("tests/fixtures/example-oob.json") as { defs: { prov: unknown }[] };
    oob.defs[0]!.prov = { confidence: "A", source: ["inexistante"] };
    writeFileSync(join(dir, "s", "oob.su.json"), JSON.stringify(oob));
    writeFileSync(join(dir, "s", "divers.json"), "{}");
    writeFileSync(join(dir, "s", "equipment.json"), "{ cassé");
    const rep = validateDataDir(dir);
    const byName = Object.fromEntries(rep.files.map((f) => [f.file.split(/[\\/]/).pop(), f]));
    expect(byName["sources.json"]!.ok).toBe(true);
    expect(byName["oob.su.json"]!.errors.join()).toContain("inexistante");
    expect(byName["divers.json"]!.ok).toBe(false);
    expect(byName["equipment.json"]!.errors.join()).toContain("JSON invalide");
  });
});
