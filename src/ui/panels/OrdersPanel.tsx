/**
 * Ordres du tour (jalon 4) : délai de transmission de chaque ordre, départ conditionnel (heure, fin d'un autre ordre,
 * ennemi proche) et abandon (pertes, ennemi proche → halte ou repli). Plus bas, les ordres des tours précédents encore
 * en transmission, en attente ou en cours.
 */
import type { Condition } from "../../schema";
import type { AbortRule } from "../../sim/game/turn";
import { clockLabel, draftId, drafts, game, liveViews, removeDraft, setDraftOptions, turnInfo } from "../game";
import { showOrders } from "./TurnBar";

const KIND: Record<string, string> = { move: "déplacement", line: "ligne de front", defend: "défense", attack: "attaque", reserve: "réserve", halt: "halte" };
const STATUS: Record<string, string> = { inTransmission: "en transmission", waiting: "en attente", active: "en cours", done: "exécuté", aborted: "abandonné", superseded: "remplacé" };

function encodeStart(c: Condition | undefined): string {
  if (!c) return "";
  if (c.type === "atTime") return `t:${c.minute}`;
  if (c.type === "orderComplete") return `after:${c.orderId}`;
  if (c.type === "enemyWithin") return `enemy:${c.dist_m}`;
  return "";
}
function decodeStart(v: string): Condition | null {
  const [k, x] = v.split(":") as [string, string];
  if (k === "t") return { type: "atTime", minute: Number(x) };
  if (k === "after") return { type: "orderComplete", orderId: x };
  if (k === "enemy") return { type: "enemyWithin", dist_m: Number(x) };
  return null;
}
function encodeAbort(a: AbortRule | undefined): string {
  if (!a) return "";
  if (a.when.type === "lossesExceed") return `loss:${a.when.pct}:${a.then}`;
  if (a.when.type === "enemyWithin") return `enemy:${a.when.dist_m}:${a.then}`;
  return "";
}
function decodeAbort(v: string): AbortRule | null {
  const [k, x, then] = v.split(":") as [string, string, "halt" | "fallback"];
  if (k === "loss") return { when: { type: "lossesExceed", pct: Number(x) }, then };
  if (k === "enemy") return { when: { type: "enemyWithin", dist_m: Number(x) }, then };
  return null;
}

export function OrdersPanel() {
  const g = game.value;
  const t = turnInfo.value;
  if (!showOrders.value || !g || !t) return null;
  const views = liveViews.value;
  const nameOf = (id: string): string => views.get(id)?.def.shortName ?? id;
  const list = drafts.value;
  const draftIds = new Set(list.map((_, k) => draftId(k)));
  const inFlight = Object.values(g.runtime).filter((r) => !draftIds.has(r.id) && (r.status === "inTransmission" || r.status === "waiting" || r.status === "active"));
  // Heures de départ proposées : chaque sous-pas des trois prochaines heures.
  const times: number[] = [];
  for (let m = t.from + 10; m <= t.from + 180; m += 10) times.push(m);
  return (
    <div class="panel side-panel orders-panel" aria-label="Ordres du tour">
      <h3>Ordres du tour <button type="button" class="up-close" onClick={() => (showOrders.value = false)} aria-label="Fermer">×</button></h3>
      {list.length === 0 && <div class="sp-empty">Aucun ordre ce tour. Glissez un pion, ou tracez au clic droit.</div>}
      {list.map((q, k) => {
        const id = draftId(k);
        const rt = g.runtime[id];
        const prior = [...list.slice(0, k).map((_, j) => draftId(j)), ...inFlight.map((r) => r.id)];
        return (
          <div class="op-item" key={id}>
            <div class="op-head">
              <span><b>{nameOf(q.req.target)}</b>{q.req.kind === "line" && q.req.targets.length > 1 ? ` + ${q.req.targets.length - 1}` : ""} · {KIND[q.req.kind]}</span>
              <button type="button" class="op-del" onClick={() => removeDraft(k)} title="Retirer cet ordre" aria-label="Retirer cet ordre">✕</button>
            </div>
            {rt && <div class="op-meta">{id} · transmis en {rt.delay_min} min : en vigueur à {clockLabel(rt.effectiveAt)}</div>}
            <label>Départ
              <select value={encodeStart(q.start)} onChange={(e) => setDraftOptions(k, { start: decodeStart((e.target as HTMLSelectElement).value) })}>
                <option value="">dès réception</option>
                {times.map((m) => <option value={`t:${m}`}>à {clockLabel(m)}</option>)}
                {prior.map((p) => <option value={`after:${p}`}>quand l'ordre {p} est exécuté</option>)}
                <option value="enemy:1000">quand l'ennemi est à moins de 1 km</option>
                <option value="enemy:2000">quand l'ennemi est à moins de 2 km</option>
              </select>
            </label>
            <label>Abandon
              <select value={encodeAbort(q.abort)} onChange={(e) => setDraftOptions(k, { abort: decodeAbort((e.target as HTMLSelectElement).value) })}>
                <option value="">jamais</option>
                <option value="enemy:500:halt">ennemi à moins de 500 m : halte</option>
                <option value="enemy:500:fallback">ennemi à moins de 500 m : repli</option>
                <option value="loss:20:fallback">pertes &gt; 20 % : repli</option>
                <option value="loss:40:halt">pertes &gt; 40 % : halte</option>
              </select>
            </label>
          </div>
        );
      })}
      {inFlight.length > 0 && <h3>Ordres des tours précédents</h3>}
      {inFlight.map((r) => {
        const q = g.queued[r.id];
        return (
          <div class="op-item" key={r.id}>
            <div class="op-head">
              <span><b>{q ? nameOf(q.req.target) : r.id}</b> · {q ? KIND[q.req.kind] : ""}</span>
              <span class={`op-status ${r.status}`}>{STATUS[r.status]}{r.status === "inTransmission" ? ` → ${clockLabel(r.effectiveAt)}` : ""}</span>
            </div>
            <div class="op-meta">{r.id}{q?.start ? " · départ conditionnel" : ""}{q?.abort ? " · abandon prévu" : ""}</div>
          </div>
        );
      })}
    </div>
  );
}
