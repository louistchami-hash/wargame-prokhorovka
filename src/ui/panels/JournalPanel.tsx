/**
 * Journal des événements (jalon 4) : ordres reçus, en attente, exécutés, abandonnés ; contacts établis ou rompus. Un clic
 * centre la carte sur l'événement et place la relecture à son heure.
 */
import { signal } from "@preact/signals";
import type { GameEvent, Vec2 } from "../../schema";
import { cancelDecision, cancelled, clockLabel, game, lastReplay, phase } from "../game";
import { replayMinute, replayOpen, seekMinute } from "../replay";
import { showJournal, showOrders } from "./TurnBar";

const all = signal(false);

export function JournalPanel({ locate }: { locate: (p: Vec2) => void }) {
  const g = game.value;
  if (!showJournal.value || !g) return null;
  const r = lastReplay.value;
  const events: GameEvent[] = all.value || !r ? g.log : g.log.filter((e) => e.minute >= r.from);
  const now = replayOpen.value && r ? replayMinute.value : Infinity;
  return (
    <div class={`panel side-panel journal-panel${showOrders.value ? " stacked" : ""}`} aria-label="Journal">
      <h3>
        Journal
        <span>
          <label class="jn-filter"><input type="checkbox" checked={all.value} onChange={(e) => (all.value = (e.target as HTMLInputElement).checked)} /> toute la partie</label>
          <button type="button" class="up-close" onClick={() => (showJournal.value = false)} aria-label="Fermer">×</button>
        </span>
      </h3>
      {events.length === 0 && <div class="sp-empty">Rien à signaler{r ? " ce tour" : " pour l'instant"}.</div>}
      {[...events].reverse().map((e, i) => (
        <div key={i} class={`jn-item ${e.kind}${e.minute > now ? " future" : ""}`} onClick={() => { if (e.pos) locate(e.pos); if (r && e.minute >= r.from && e.minute <= r.to) seekMinute(e.minute); }}>
          <span class="jn-time">{clockLabel(e.minute)}</span>
          <span class="jn-text">{e.text}</span>
          {e.kind === "initiative" && r && e.minute >= r.from && phase.value === "orders" && (() => {
            const d = e.data as { unit: string; decision: string } | undefined;
            const done = d && cancelled.value.has(`${e.minute}|${d.unit}|${d.decision}`);
            return <button type="button" class="jn-undo" disabled={!!done} title="Annuler cette décision : l'élément reprend son ordre sans la reprendre" onClick={(ev) => { ev.stopPropagation(); cancelDecision(e); }}>{done ? "annulée" : "Annuler"}</button>;
          })()}
        </div>
      ))}
    </div>
  );
}
