import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TerrainData } from "../../src/schema";
import { dist } from "../../src/sim/core/geom";
import { createContext } from "../../src/sim/game/context";
import { createGame, orderDelay, replayGame, resolveTurn, type QueuedOrder } from "../../src/sim/game/turn";
import { buildUnitViews } from "../../src/sim/scenario/unitViews";
import { loadAssembled, scenarioDir } from "../../tools/lib/scenario-files";

const a = loadAssembled("prokhorovka-1943");
const terrain = TerrainData.parse(JSON.parse(readFileSync(join(scenarioDir("prokhorovka-1943"), "baked", "terrain.json"), "utf8")));
const views = buildUnitViews(a.defs, a.states);
const ctx = createContext({ scenario: a.scenario, terrain, defsById: a.defsById, views, catalog: a.catalog });
const BTN = "su.29tk.32.tb1";
const DIV = "su.18tk";
const pos = (id: string) => a.states[id]!.pos!;
const move = (target: string, dx: number, dy: number, extra: Partial<QueuedOrder> = {}): QueuedOrder =>
  ({ req: { kind: "move", target, dest: { x: views.get(target)!.pos.x + dx, y: views.get(target)!.pos.y + dy } }, side: a.defsById.get(target)!.side, ...extra });

describe("tour simultané (jalon 4)", () => {
  it("un tour = 6 sous-pas de 10 min ; trajectoires de 61 points", () => {
    const r = resolveTurn(ctx, createGame(ctx, a.states, 7), [move(BTN, -800, 600)]);
    expect(r.state.minute).toBe(60);
    expect(r.state.turn).toBe(1);
    expect(r.replays.SU!.trails[BTN]!.length).toBe(61);
    expect(r.replays.SU!.from).toBe(0);
    expect(r.replays.SU!.to).toBe(60);
  });

  it("délais : un bataillon proche de son QG au sous-pas suivant ; une division entière en 1 à 2 h", () => {
    const g = createGame(ctx, a.states, 1);
    expect(orderDelay(ctx, g.units, { kind: "move", target: BTN, dest: pos(BTN) })).toBe(10);
    const d = orderDelay(ctx, g.units, { kind: "move", target: DIV, dest: views.get(DIV)!.pos });
    expect(d).toBeGreaterThanOrEqual(60);
    expect(d).toBeLessThanOrEqual(120);
    // La division ne bouge pas avant l'entrée en vigueur de l'ordre.
    const r = resolveTurn(ctx, g, [move(DIV, -2000, -1500)]);
    const rt = Object.values(r.state.runtime)[0]!;
    expect(rt.effectiveAt).toBe(d);
    if (d >= 60) for (const l of views.get(DIV)!.leaves) expect(dist(r.state.units[l]!.pos!, pos(l))).toBeLessThan(1);
  });

  it("départ à heure fixe et enchaînement « quand l'ordre précédent est fini »", () => {
    const g = createGame(ctx, a.states, 1);
    const r1 = resolveTurn(ctx, g, [move(BTN, -300, 0, { start: { type: "atTime", minute: 40 } }), move(BTN, -300, 300, { start: { type: "orderComplete", orderId: "o1" } })]);
    const tr = r1.replays.SU!.trails[BTN]!;
    expect(dist(tr[39]!, pos(BTN))).toBeLessThan(1); // immobile jusqu'à 05:40
    expect(dist(tr[60]!, pos(BTN))).toBeGreaterThan(100);
    let st = r1.state;
    for (let k = 0; k < 3 && st.runtime.o2!.status !== "done"; k++) st = resolveTurn(ctx, st, []).state;
    expect(st.runtime.o1!.status).toBe("done");
    expect(st.runtime.o2!.status).toBe("done");
    expect(st.log.some((e) => e.kind === "orderWaiting")).toBe(true);
  });

  it("abandon : repli vers la position de départ quand l'ennemi approche", () => {
    const g = createGame(ctx, a.states, 1);
    const r = resolveTurn(ctx, g, [move(BTN, 4000, 0, { abort: { when: { type: "enemyWithin", dist_m: 50_000 }, then: "fallback" } })]);
    expect(r.state.runtime.o1!.status).toBe("aborted");
    expect(r.state.log.some((e) => e.kind === "orderAborted")).toBe(true);
  });

  it("un ordre direct plus récent l'emporte sur l'ordre de la formation (Q11)", () => {
    const g = createGame(ctx, a.states, 1);
    const brig = "su.29tk.32";
    const r = resolveTurn(ctx, g, [move(brig, -1500, 0), move(BTN, 0, 900)]);
    let st = r.state;
    for (let k = 0; k < 2; k++) st = resolveTurn(ctx, st, []).state;
    expect(st.units[BTN]!.orders![0]).toBe("o2");
    expect(st.units[BTN]!.pos!.y).toBeGreaterThan(pos(BTN).y + 500);
  });

  it("déterminisme : même graine et mêmes ordres, même empreinte ; la relecture d'une sauvegarde la retrouve", () => {
    const history: QueuedOrder[][] = [[move(BTN, -800, 600), move("de.lssah", 1500, 800)], [], [move(DIV, -2000, -1500)]];
    const x = replayGame(ctx, a.states, 42, history);
    const y = replayGame(ctx, a.states, 42, structuredClone(history));
    expect(x.hashes).toEqual(y.hashes);
    expect(x.hashes.length).toBe(3);
    const z = replayGame(ctx, a.states, 42, [history[0]!, [], []]);
    expect(z.hashes[2]).not.toBe(x.hashes[2]);
  });
});
