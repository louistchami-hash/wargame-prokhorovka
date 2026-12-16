import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TerrainData } from "../../src/schema";
import { dist, distPointPolyline, polylineLength } from "../../src/sim/core/geom";
import { stateHash } from "../../src/sim/core/hash";
import { createContext } from "../../src/sim/game/context";
import { allocateWidths } from "../../src/sim/game/plan";
import { createSandbox, issueOrder, stepSandbox } from "../../src/sim/game/sandbox";
import { buildUnitViews } from "../../src/sim/scenario/unitViews";
import { linkQuality } from "../../src/sim/systems/command";
import { cellOf } from "../../src/sim/systems/costGrid";
import { frontageRange, holdsFront } from "../../src/sim/systems/front";
import { findPath } from "../../src/sim/systems/pathfind";
import { loadAssembled, scenarioDir } from "../../tools/lib/scenario-files";

const a = loadAssembled("prokhorovka-1943");
const terrain = TerrainData.parse(JSON.parse(readFileSync(join(scenarioDir("prokhorovka-1943"), "baked", "terrain.json"), "utf8")));
const views = buildUnitViews(a.defs, a.states);
const ctx = createContext({ scenario: a.scenario, terrain, defsById: a.defsById, views, catalog: a.catalog });
const crossings = terrain.features.filter((f): f is Extract<typeof f, { kind: "crossing" }> => f.kind === "crossing" && f.lineId === "psel");

describe("grille de coût et chemins", () => {
  it("la Psel est infranchissable aux chenillés hors ponts et gués ; l'infanterie la passe à gué", () => {
    const g = ctx.grid("tracked_medium");
    const foot = ctx.grid("foot");
    const psel = terrain.features.find((f) => f.id === "psel") as Extract<(typeof terrain.features)[number], { kind: "line" }>;
    const p = psel.geometry[40]!;
    const near = crossings.some((c) => dist(c.pos, p) < 300);
    expect(near).toBe(false);
    expect(Number.isFinite(g.minutes[cellOf(g, p)]!)).toBe(false);
    expect(Number.isFinite(foot.minutes[cellOf(foot, p)]!)).toBe(true);
    for (const c of crossings) expect(Number.isFinite(g.minutes[cellOf(g, c.pos)]!), c.id).toBe(true);
  });

  it("un chemin de chars à travers la Psel passe par un franchissement", () => {
    const r = findPath(ctx.grid("tracked_medium"), { x: -4000, y: 1500 }, { x: -4500, y: 5000 })!;
    expect(r).not.toBeNull();
    const via = crossings.some((c) => distPointPolyline(c.pos, r.path) < 150);
    expect(via).toBe(true);
    expect(r.path.length).toBeLessThan(40); // lissé
  });

  it("la route est plus rapide que le tout-terrain", () => {
    const g = ctx.grid("wheeled");
    const road = terrain.features.find((f) => f.id === "route-belgorod-prokhorovka") as Extract<(typeof terrain.features)[number], { kind: "line" }>;
    const p = road.geometry[20]!;
    expect(g.minutes[cellOf(g, p)]!).toBeLessThan(g.minutes[cellOf(g, { x: p.x + 600, y: p.y - 600 })]!);
  });
});

describe("fronts et liens au QG", () => {
  it("chaque élément de combat a un front de départ dans ses largeurs possibles, orienté vers l'ennemi", () => {
    let n = 0;
    for (const [id, s] of Object.entries(a.states)) {
      const d = a.defsById.get(id)!;
      if (!holdsFront(d) || s.posture === "reserve") { expect(s.front).toBeUndefined(); continue; }
      const r = frontageRange(d, s.posture, a.scenario.scale.levels);
      expect(s.front!.width_km * 1000).toBeGreaterThanOrEqual(Math.min(r.min, r.opt) - 1e-6);
      expect(s.front!.width_km * 1000).toBeLessThanOrEqual(r.max + 1e-6);
      n++;
    }
    expect(n).toBeGreaterThan(60);
  });

  it("qualité du lien : 1 dans le rayon, nulle à deux rayons", () => {
    expect(linkQuality(900, 1000)).toBe(1);
    expect(linkQuality(1500, 1000)).toBeCloseTo(0.5);
    expect(linkQuality(2500, 1000)).toBe(0);
  });
});

describe("ordres et bac à sable", () => {
  it("allocation des largeurs : au prorata, bornée", () => {
    const w = allocateWidths(3000, [{ w: 1, min: 300, max: 2500 }, { w: 3, min: 300, max: 1000 }, { w: 1, min: 300, max: 2500 }]);
    expect(w[1]).toBe(1000);
    expect(w[0]).toBeCloseTo(1000);
    expect(w.reduce((s, x) => s + x, 0)).toBeCloseTo(3000);
  });

  it("un bataillon de chars avance d'environ 1 à 2,5 km en 10 minutes et se déploie à l'arrivée", () => {
    const id = "su.18tk.181.tb1";
    let st = createSandbox(ctx, a.states);
    const p0 = st.units[id]!.pos!;
    st = issueOrder(ctx, st, { kind: "move", target: id, dest: { x: p0.x - 3000, y: p0.y - 1000 } });
    st = stepSandbox(ctx, st, 10);
    const d = dist(p0, st.units[id]!.pos!);
    expect(d).toBeGreaterThan(800);
    expect(d).toBeLessThan(2600);
    expect(st.units[id]!.posture).toBe("march");
    expect(st.units[id]!.front).toBeUndefined();
    st = stepSandbox(ctx, st, 60);
    expect(st.tasks[id]).toBeUndefined();
    expect(st.units[id]!.front).toBeDefined();
    expect(st.minute).toBe(70);
  });

  it("ligne tenue par une brigade : répartition, réserve, soutiens derrière", () => {
    let st = createSandbox(ctx, a.states);
    const v = views.get("su.29tk.32")!;
    const c = v.pos;
    const line = [{ x: c.x - 1500, y: c.y - 1500 }, { x: c.x + 1500, y: c.y - 2500 }];
    st = issueOrder(ctx, st, { kind: "hold", target: "su.29tk.32", line });
    const order = st.orders[0]!;
    expect(order.kind).toBe("hold");
    const assigned = Object.keys((order as { assignments: Record<string, unknown> }).assignments);
    const fighters = v.leaves.filter((l) => holdsFront(a.defsById.get(l)!));
    expect(assigned.length).toBeGreaterThan(0);
    expect(assigned.length).toBeLessThan(fighters.length + 1);
    for (const l of v.leaves) expect(st.tasks[l], l).toBeDefined();
    st = stepSandbox(ctx, st, 120);
    for (const l of assigned) {
      expect(st.tasks[l]).toBeUndefined();
      const f = st.units[l]!.front!;
      expect(distPointPolyline(f.line[0]!, line)).toBeLessThan(5);
      expect(f.width_km).toBeGreaterThan(0.2);
    }
    // Total tenu ≤ longueur de la ligne (+ marge de recouvrement nulle ici).
    const held = assigned.reduce((s, l) => s + polylineLength(st.units[l]!.front!.line), 0);
    expect(held).toBeLessThanOrEqual(polylineLength(line) + 1);
  });

  it("un élément éloigné de son QG voit son lien se dégrader", () => {
    let st = createSandbox(ctx, a.states);
    const id = "su.18tk.181.tb1";
    const p0 = st.units[id]!.pos!;
    expect(st.units[id]!.command.linkQuality).toBe(1);
    st = issueOrder(ctx, st, { kind: "move", target: id, dest: { x: p0.x - 9000, y: p0.y - 6000 } });
    st = stepSandbox(ctx, st, 90);
    expect(st.units[id]!.command.linkQuality).toBeLessThan(1);
  });

  it("déterminisme : mêmes ordres, même empreinte", () => {
    const run = (): string => {
      let st = createSandbox(ctx, a.states);
      st = issueOrder(ctx, st, { kind: "move", target: "de.lssah", dest: { x: 2500, y: 2500 } });
      const c = views.get("su.29tk")!.pos;
      st = issueOrder(ctx, st, { kind: "hold", target: "su.29tk", line: [{ x: c.x - 3000, y: c.y - 2000 }, { x: c.x + 2000, y: c.y - 4000 }] });
      st = stepSandbox(ctx, st, 10);
      st = stepSandbox(ctx, st, 10);
      return stateHash({ m: st.minute, u: st.units, t: st.tasks });
    };
    expect(run()).toBe(run());
  });
});
