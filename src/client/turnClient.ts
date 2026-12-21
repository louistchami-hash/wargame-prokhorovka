/**
 * Côté page : envoie les ordres au worker et attend le tour résolu. Si le navigateur refuse le worker, le même moteur
 * tourne dans la page (plus lent pour l'interface, résultat identique).
 */
import type { UnitState } from "../schema";
import type { createContext, SimContext } from "../sim/game/context";
import { replayGame, resolveTurn, type GameRun, type QueuedOrder, type TurnResult } from "../sim/game/turn";
import type { WorkerRequest } from "./turnWorker";

type Pending = { ok: (v: never) => void; ko: (e: Error) => void };

export class TurnClient {
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, Pending>();
  /** Le worker a-t-il répondu ? (sinon calcul dans la page) */
  usingWorker = false;

  constructor(private readonly ctx: SimContext, private readonly units0: Record<string, UnitState>, init: Parameters<typeof createContext>[0]) {
    try {
      this.worker = new Worker(new URL("./turnWorker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (e: MessageEvent<{ type: string; id?: number; result?: unknown; message?: string }>) => {
        const m = e.data;
        if (m.type === "ready") { this.usingWorker = true; return; }
        const p = m.id !== undefined ? this.pending.get(m.id) : undefined;
        if (!p) return;
        this.pending.delete(m.id!);
        if (m.type === "error") p.ko(new Error(m.message));
        else p.ok(m.result as never);
      };
      this.worker.onerror = () => { this.worker = null; this.usingWorker = false; for (const p of this.pending.values()) p.ko(new Error("worker indisponible")); this.pending.clear(); };
      this.post({ type: "init", ctx: init, units: units0 });
    } catch {
      this.worker = null;
    }
  }

  private post(m: WorkerRequest): void {
    this.worker?.postMessage(m);
  }

  private call<T>(m: WorkerRequest & { id: number }, local: () => T): Promise<T> {
    if (!this.worker || !this.usingWorker) return Promise.resolve().then(local);
    return new Promise<T>((ok, ko) => {
      this.pending.set(m.id, { ok: ok as (v: never) => void, ko });
      this.post(m);
    }).catch(() => local());
  }

  resolve(state: GameRun, orders: QueuedOrder[]): Promise<TurnResult> {
    const id = ++this.seq;
    return this.call({ type: "resolve", id, state, orders }, () => resolveTurn(this.ctx, state, orders));
  }

  replay(seed: number, history: QueuedOrder[][]): Promise<{ state: GameRun; hashes: string[] }> {
    const id = ++this.seq;
    return this.call({ type: "replay", id, seed, history }, () => replayGame(this.ctx, this.units0, seed, history));
  }
}
