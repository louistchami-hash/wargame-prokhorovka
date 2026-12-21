import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TerrainData } from "../../src/schema";
import { dist, distPointPolyline } from "../../src/sim/core/geom";
import { stateHash } from "../../src/sim/core/hash";
import { createContext } from "../../src/sim/game/context";
import { echelonCounts, planDefend } from "../../src/sim/game/plan";
import { createSandbox, issueOrder, stepSandbox } from "../../src/sim/game/sandbox";
import { buildUnitViews } from "../../src/sim/scenario/unitViews";
import { linkQuality } from "../../src/sim/systems/command";
import { cellOf } from "../../src/sim/systems/costGrid";
import { cellIndex } from "../../src/sim/systems/fields";
import { InfluenceModel } from "../../src/sim/systems/influence";
import { visibleUnits } from "../../src/sim/scenario/unitViews";
import { findPath } from "../../src/sim/systems/pathfind";
import { loadAssembled, scenarioDir } from "../../tools/lib/scenario-files";

const a = loadAssembled("prokhorovka-1943");
const terrain = TerrainData.parse(JSON.parse(readFileSync(join(scenarioDir("prokhorovka-1943"), "baked", "terrain.json"), "utf8")));
const views = buildUnitViews(a.defs, a.states);
const ctx = createContext({ scenario: a.scenario, terrain, defsById: a.defsById, views, catalog: a.catalog });
/** Direction (unitaire) qui s'éloigne du barycentre de l'ennemi. */
function awayFromEnemy(p: { x: number; y: number }, side: string): { x: number; y: number } {
  let x = 0, y = 0, n = 0;
  for (const [id, u] of Object.entries(a.states)) if (u.pos && a.defsById.get(id)!.side !== side) { x += u.pos.x; y += u.pos.y; n++; }
  const dx = p.x - x / n, dy = p.y - y / n, L = Math.hypot(dx, dy) || 1;
  return { x: dx / L, y: dy / L };
}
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

describe("zones, territoire et liens au QG", () => {
  const model = new InfluenceModel(terrain, ctx.zoneGrid, ctx.zoneBarriers, a.defsById, a.catalog);
  it("aucune zone au départ ; un cap vers l'ennemi pour chaque élément", () => {
    for (const s of Object.values(a.states)) { expect(s.zone).toBeUndefined(); expect(s.facing).toBeTypeOf("number"); }
  });

  it("zones d'un même camp sans superposition, et arrêtées par la Psel", () => {
    const vis = visibleUnits(views, 3);
    const zones = model.zones(vis, views, a.states, 3);
    const n = ctx.zoneGrid.cols * ctx.zoneGrid.rows;
    for (const side of ["DE", "SU"]) {
      const count = new Uint8Array(n);
      for (const z of zones.filter((x) => x.side === side)) for (let i = 0; i < n; i++) if (z.s[i]! > 0) count[i]!++;
      expect(Math.max(...count)).toBeLessThanOrEqual(1);
    }
    // Aucune cellule de la Psel n'appartient à une zone.
    for (const z of zones) for (let i = 0; i < n; i++) if (ctx.zoneBarriers[i] === 2) expect(z.s[i]! > 0).toBe(false);
  });

  it("territoire à trois états : contrôlé par chaque camp et disputé entre eux", () => {
    const t = model.territory(a.states);
    const count = [0, 0, 0, 0];
    for (const v of t) count[v]!++;
    expect(count[1]).toBeGreaterThan(500);
    expect(count[2]).toBeGreaterThan(500);
    expect(count[3]).toBeGreaterThan(50);
  });

  it("qualité du lien : 1 dans le rayon, nulle à deux rayons", () => {
    expect(linkQuality(900, 1000)).toBe(1);
    expect(linkQuality(1500, 1000)).toBeCloseTo(0.5);
    expect(linkQuality(2500, 1000)).toBe(0);
  });
});

describe("ordres et bac à sable", () => {
  it("échelons : parts arrondies, au moins un élément en premier échelon", () => {
    expect(echelonCounts(18, { first: 0.7, second: 0.2, reserve: 0.1 })).toEqual([13, 4, 1]);
    expect(echelonCounts(1, { first: 0.6, second: 0.15, reserve: 0.25 })).toEqual([1, 0, 0]);
    expect(echelonCounts(4, { first: 0.6, second: 0.15, reserve: 0.25 })).toEqual([2, 1, 1]);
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
    st = stepSandbox(ctx, st, 60);
    expect(st.tasks[id]).toBeUndefined();
    expect(st.units[id]!.posture).toBe("defend");
    expect(st.minute).toBe(70);
  });

  it("défendre une zone : coupée par la Psel, échelons dans la profondeur, sous-zones sans superposition", () => {
    const c = views.get("su.18tk")!.pos;
    // Zone tracée qui déborde au-delà de la Psel (au nord du 18e Corps).
    const ring = [{ x: c.x - 3000, y: c.y - 3500 }, { x: c.x + 3000, y: c.y - 3500 }, { x: c.x + 3000, y: c.y + 2500 }, { x: c.x - 3000, y: c.y + 2500 }];
    const plan = planDefend(ctx, a.states, "su.18tk", ring, "o1", { first: 0.7, second: 0.2, reserve: 0.1 });
    const g = ctx.zoneGrid;
    expect(plan.footprint.length).toBeGreaterThan(0);
    // Coupée par la Psel : plus petite que la zone tracée, et plus petite qu'avec franchissement explicite.
    const area = (r: { x: number; y: number }[]): number => Math.abs(r.reduce((s2, p, i) => { const q = r[(i + 1) % r.length]!; return s2 + p.x * q.y - q.x * p.y; }, 0)) / 2;
    const crossing = planDefend(ctx, a.states, "su.18tk", ring, "o1", { first: 0.7, second: 0.2, reserve: 0.1 }, true);
    expect(area(plan.footprint[0]!)).toBeLessThan(area(ring) * 0.9);
    expect(area(plan.footprint[0]!)).toBeLessThan(area(crossing.footprint[0]!));
    for (const t of plan.tasks.values()) expect(ctx.zoneBarriers[cellIndex(g, t.dest)]).not.toBe(2);
    const ech = [...plan.echelon.values()];
    expect(ech.filter((e) => e === 1).length).toBeGreaterThan(ech.filter((e) => e === 2).length);
    expect(ech).toContain(3);
    let st = createSandbox(ctx, a.states);
    st = issueOrder(ctx, st, { kind: "defend", target: "su.18tk", zone: ring });
    expect(st.orders[0]!.kind).toBe("defend");
    st = stepSandbox(ctx, st, 180);
    const held = views.get("su.18tk")!.leaves.filter((l) => st.units[l]!.zone);
    expect(held.length).toBeGreaterThan(5);
    for (const l of held) expect(st.units[l]!.zone!.area_km2).toBeGreaterThan(0);
  });

  it("attaque : premier échelon vers le bout de l'axe, second derrière", () => {
    let st = createSandbox(ctx, a.states);
    const c = views.get("su.29tk")!.pos;
    const axis = [c, { x: c.x - 2500, y: c.y - 1500 }, { x: c.x - 4500, y: c.y - 3000 }];
    st = issueOrder(ctx, st, { kind: "attack", target: "su.29tk", axis });
    const tasks = Object.values(st.tasks);
    const end = axis[2]!;
    const d = tasks.map((t) => dist(t.dest, end)).sort((x, y) => x - y);
    expect(tasks.some((t) => t.posture === "attack")).toBe(true);
    expect(tasks.some((t) => t.posture === "advance")).toBe(true);
    expect(d[0]!).toBeLessThan(1500);
  });

  it("un élément éloigné de son QG voit son lien se dégrader", () => {
    let st = createSandbox(ctx, a.states);
    const id = "su.18tk.181.tb1";
    const p0 = st.units[id]!.pos!;
    expect(st.units[id]!.command.linkQuality).toBe(1);
    // Vers l'arrière (à l'opposé de l'ennemi) : un élément ne traverse jamais l'ennemi.
    const away = awayFromEnemy(p0, "SU");
    st = issueOrder(ctx, st, { kind: "move", target: id, dest: { x: p0.x + away.x * 8000, y: p0.y + away.y * 8000 } });
    st = stepSandbox(ctx, st, 90);
    expect(st.units[id]!.command.linkQuality).toBeLessThan(1);
  });

  it("déterminisme : mêmes ordres, même empreinte", () => {
    const run = (): string => {
      let st = createSandbox(ctx, a.states);
      st = issueOrder(ctx, st, { kind: "move", target: "de.lssah", dest: { x: 2500, y: 2500 } });
      const c = views.get("su.29tk")!.pos;
      st = issueOrder(ctx, st, { kind: "defend", target: "su.29tk", zone: [{ x: c.x - 3000, y: c.y - 2000 }, { x: c.x + 2000, y: c.y - 4000 }, { x: c.x + 2500, y: c.y - 1000 }] });
      st = stepSandbox(ctx, st, 10);
      st = stepSandbox(ctx, st, 10);
      return stateHash({ m: st.minute, u: st.units, t: st.tasks });
    };
    expect(run()).toBe(run());
  });
});

describe("qualité des mouvements (jalon 3.5)", () => {
  it("toutes les unités peuvent recevoir un ordre de mouvement, QG compris", () => {
    let st = createSandbox(ctx, a.states);
    const ids = Object.keys(a.states).sort();
    for (const id of ids) {
      const p = a.states[id]!.pos!;
      st = issueOrder(ctx, st, { kind: "move", target: id, dest: { x: p.x + 800, y: p.y - 600 } });
      expect(st.tasks[id], id).toBeDefined();
    }
  });

  it("une formation marche en colonne : départs échelonnés, trajectoires minute par minute", () => {
    let st = createSandbox(ctx, a.states);
    const c = views.get("su.18tk")!.pos;
    st = issueOrder(ctx, st, { kind: "move", target: "su.18tk", dest: { x: c.x - 3000, y: c.y - 2500 } });
    // Places échelonnées dans la colonne (cohésion) au lieu d'attentes fixes.
    const vs = Object.values(st.tasks).map((t) => t.form?.v ?? 0);
    expect(Math.min(...vs)).toBeLessThan(0);
    // Deux colonnes parallèles au-delà de 10 éléments : chaque rang a deux éléments.
    expect(new Set(vs).size).toBeGreaterThanOrEqual(vs.length / 2);
    st = stepSandbox(ctx, st, 10);
    for (const tr of Object.values(st.trails!)) expect(tr.length).toBe(11);
  });

  it("ligne de front : les éléments se répartissent le long du tracé", () => {
    let st = createSandbox(ctx, a.states);
    const c = views.get("su.29tk.32")!.pos;
    // Tracé en arrière, côté soviétique (loin de l'ennemi).
    const line = [{ x: c.x + 500, y: c.y + 2500 }, { x: c.x + 2500, y: c.y + 1000 }];
    st = issueOrder(ctx, st, { kind: "line", target: "su.29tk.32", targets: ["su.29tk.32"], line });
    st = stepSandbox(ctx, st, 180);
    const fighters = views.get("su.29tk.32")!.leaves.filter((l) => !a.defsById.get(l)!.isHQ && a.defsById.get(l)!.branch !== "artillery");
    for (const l of fighters) expect(distPointPolyline(st.units[l]!.pos!, line)).toBeLessThan(250);
  });
});
