/**
 * Web Worker du moteur (CONCEPTION §1.3) : c'est lui qui fait autorité. Il reçoit le contexte du scénario une fois, puis
 * résout chaque tour et rejoue les sauvegardes. Aucun accès au DOM.
 */
import type { UnitState } from "../schema";
import { createContext, type SimContext } from "../sim/game/context";
import { replayGame, resolveTurn, type GameRun, type QueuedOrder } from "../sim/game/turn";

export type WorkerRequest =
  | { type: "init"; ctx: Parameters<typeof createContext>[0]; units: Record<string, UnitState> }
  | { type: "resolve"; id: number; state: GameRun; orders: QueuedOrder[] }
  | { type: "replay"; id: number; seed: number; history: QueuedOrder[][] };

let ctx: SimContext | null = null;
let units0: Record<string, UnitState> = {};

const post = (m: unknown): void => (self as unknown as { postMessage(m: unknown): void }).postMessage(m);

self.onmessage = (e: MessageEvent<WorkerRequest>): void => {
  const m = e.data;
  try {
    if (m.type === "init") {
      ctx = createContext(m.ctx);
      units0 = m.units;
      post({ type: "ready" });
    } else if (m.type === "resolve") {
      const t0 = performance.now();
      const r = resolveTurn(ctx!, m.state, m.orders);
      post({ type: "resolved", id: m.id, result: r, ms: performance.now() - t0 });
    } else {
      const t0 = performance.now();
      const r = replayGame(ctx!, units0, m.seed, m.history);
      post({ type: "replayed", id: m.id, result: r, ms: performance.now() - t0 });
    }
  } catch (err) {
    post({ type: "error", id: "id" in m ? m.id : -1, message: err instanceof Error ? err.message : String(err) });
  }
};
