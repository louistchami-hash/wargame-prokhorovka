import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TerrainData } from "../../src/schema";
import { dist } from "../../src/sim/core/geom";
import { createContext } from "../../src/sim/game/context";
import { createGame, resolveTurn, type GameRun, type QueuedOrder } from "../../src/sim/game/turn";
import { buildUnitViews } from "../../src/sim/scenario/unitViews";
import { findPath } from "../../src/sim/systems/pathfind";
import { loadAssembled, scenarioDir } from "../../tools/lib/scenario-files";

const a = loadAssembled("prokhorovka-1943");
const terrain = TerrainData.parse(JSON.parse(readFileSync(join(scenarioDir("prokhorovka-1943"), "baked", "terrain.json"), "utf8")));
const views = buildUnitViews(a.defs, a.states);
const ctx = createContext({ scenario: a.scenario, terrain, defsById: a.defsById, views, catalog: a.catalog });
const P = (id: string) => views.get(id)!.pos;
const L = P("de.lssah"), T29 = P("su.29tk"), T18 = P("su.18tk");

/** Les trois cas demandés le 2026-12-21 : attaque de la LSSAH, marche du 29e Corps blindé, défense de zone du 18e. */
const CASES: [string, QueuedOrder][] = [
  ["attaque de la LSSAH", { side: "DE", req: { kind: "attack", target: "de.lssah", axis: [L, { x: L.x + 1500, y: L.y + 1200 }, { x: L.x + 3200, y: L.y + 2200 }] } }],
  ["marche du 29e Corps blindé", { side: "SU", req: { kind: "move", target: "su.29tk", dest: { x: T29.x + 2500, y: T29.y + 3500 } } }],
  ["défense de zone du 18e Corps blindé", { side: "SU", req: { kind: "defend", target: "su.18tk", zone: [{ x: T18.x - 4000, y: T18.y - 3500 }, { x: T18.x - 1000, y: T18.y - 3500 }, { x: T18.x - 1000, y: T18.y - 5500 }, { x: T18.x - 4000, y: T18.y - 5500 }] } }],
];

function play(q: QueuedOrder, turns: number, pre: QueuedOrder[] = []): GameRun {
  let st = resolveTurn(ctx, createGame(ctx, a.states, 1), [...pre, q]).state;
  for (let k = 1; k < turns; k++) st = resolveTurn(ctx, st, []).state;
  return st;
}

describe("mouvement en formation (avant le jalon 5)", () => {
  for (const [label, q] of CASES) {
    it(`${label} : la formation avance, ne traverse pas l'ennemi, ne s'empile pas à l'arrêt`, () => {
      const leaves = views.get(q.req.target)!.leaves;
      const enemies = Object.keys(a.states).filter((i) => a.defsById.get(i)!.side !== q.side);
      const minEnemy = (u: GameRun["units"]) => Math.min(...leaves.map((l) => Math.min(...enemies.map((e) => dist(u[l]!.pos!, u[e]!.pos!)))));
      const e0 = minEnemy(a.states);
      const st = play(q, 4);
      expect(minEnemy(st.units)).toBeGreaterThanOrEqual(Math.min(e0, 480));
      const moved = leaves.filter((l) => dist(st.units[l]!.pos!, a.states[l]!.pos!) > 100);
      expect(moved.length / leaves.length).toBeGreaterThan(0.7);
      // Éléments arrêtés qui ont bougé : jamais empilés entre eux.
      const still = moved.filter((l) => !st.tasks[l]);
      for (let i = 0; i < still.length; i++) for (let j = i + 1; j < still.length; j++) expect(dist(st.units[still[i]!]!.pos!, st.units[still[j]!]!.pos!), `${still[i]} / ${still[j]}`).toBeGreaterThan(200);
    });
  }

  it("chemins à angle libre : pas d'escalier", () => {
    const r = findPath(ctx.grid("tracked_medium"), { x: -6000, y: -6000 }, { x: -1500, y: -2500 })!;
    expect(r.path.length).toBeLessThan(10);
    const st = resolveTurn(ctx, createGame(ctx, a.states, 1), [CASES[0]![1]]).state;
    for (const t of Object.values(st.preview.o1!)) {
      // Petits angles droits successifs (escalier) : au plus un par chemin.
      let stairs = 0;
      for (let i = 2; i < t.path.length; i++) {
        const p0 = t.path[i - 2]!, p1 = t.path[i - 1]!, p2 = t.path[i]!;
        const ux = p1.x - p0.x, uy = p1.y - p0.y, vx = p2.x - p1.x, vy = p2.y - p1.y;
        const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
        if (lu < 1 || lv < 1) continue;
        const c = (ux * vx + uy * vy) / (lu * lv);
        if (Math.abs(c) < 0.17 && lu < 160 && lv < 160) stairs++;
      }
      expect(stairs).toBeLessThanOrEqual(1);
    }
  });

  it("dispositif d'attaque : premier échelon devant, second et réserve derrière, places distinctes", () => {
    const st = resolveTurn(ctx, createGame(ctx, a.states, 1), [CASES[0]![1]]).state;
    const pv = Object.entries(st.preview.o1!);
    const vs = pv.map(([, t]) => t.form!.v);
    expect(Math.max(...vs)).toBe(0);
    expect(Math.min(...vs)).toBeLessThan(-2000);
    const dests = pv.map(([id, t]) => [id, t.dest] as const);
    for (let i = 0; i < dests.length; i++) for (let j = i + 1; j < dests.length; j++) expect(dist(dests[i]![1], dests[j]![1]), `${dests[i]![0]} / ${dests[j]![0]}`).toBeGreaterThan(200);
  });

  it("initiative : aucune → bloqué devant l'ennemi ; limitée → s'arrête et se déploie (journal)", () => {
    const id = "su.29tk.32.tb1";
    const enemy = Object.keys(a.states).filter((i) => a.defsById.get(i)!.side === "DE").sort((x, y) => dist(a.states[x]!.pos!, P(id)) - dist(a.states[y]!.pos!, P(id)))[0]!;
    const into: QueuedOrder = { side: "SU", req: { kind: "move", target: id, dest: a.states[enemy]!.pos! } };
    const strict = play(into, 2, [{ side: "SU", req: { kind: "initiative", target: "side:SU", level: "none" } }]);
    expect(strict.log.some((e) => e.kind === "blocked" && e.units[0] === id)).toBe(true);
    expect(strict.log.some((e) => e.kind === "initiative" && e.units[0] === id)).toBe(false);
    expect(dist(strict.units[id]!.pos!, a.states[enemy]!.pos!)).toBeGreaterThan(480);
    const lim = play(into, 2);
    const ev = lim.log.find((e) => e.kind === "initiative" && e.units[0] === id);
    expect(ev?.text).toContain("se déploie");
    expect(lim.units[id]!.posture).toBe("defend");
    expect((ev?.data as { decision: string }).decision).toBe("deploy");
  });
});
