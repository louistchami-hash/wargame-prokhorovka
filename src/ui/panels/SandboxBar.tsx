/**
 * Barre du bac à sable (jalon 3) : heure de la partie, « Avancer de 10 min », réserve des lignes tracées, annulation et
 * retour au début. Le tour simultané (WEGO) la remplacera au jalon 4.
 */
import { advance, cancelOrders, clockLabel, game, notice, reserveFraction, resetGame } from "../game";
import { selection } from "../state";

const RESERVES: { v: number; label: string }[] = [
  { v: 0, label: "aucune" }, { v: 1 / 4, label: "1 sur 4" }, { v: 1 / 3, label: "1 sur 3" }, { v: 1 / 2, label: "1 sur 2" },
];

export function SandboxBar() {
  const g = game.value;
  if (!g) return null;
  const moving = Object.keys(g.tasks).length;
  const sel = selection.value;
  return (
    <div class="panel sandbox-bar" role="toolbar" aria-label="Bac à sable">
      <span class="sb-title" title="Mode d'essai du mouvement : le tour simultané arrivera au jalon 4">Bac à sable</span>
      <span class="sb-clock" title="Heure de Moscou">{clockLabel(g.minute)}</span>
      <button type="button" class="sb-step" onClick={() => advance(10)} title="Exécuter les mouvements pendant 10 minutes (touche N)">Avancer de 10 min</button>
      <span class="sb-sep" />
      <label title="Part des éléments de combat gardés en réserve quand une formation reçoit une ligne à tenir">
        Réserve{" "}
        <select value={String(reserveFraction.value)} onChange={(e) => { reserveFraction.value = Number((e.currentTarget as HTMLSelectElement).value); }}>
          {RESERVES.map((r) => <option key={r.label} value={String(r.v)}>{r.label}</option>)}
        </select>
      </label>
      <button type="button" disabled={sel.length === 0 || moving === 0} onClick={() => cancelOrders(sel)} title="Arrêter les mouvements en cours des unités sélectionnées">Annuler les ordres</button>
      <button type="button" disabled={g.minute === 0 && g.orders.length === 0} onClick={() => resetGame()} title="Revenir à 05:00 et aux positions de départ">Recommencer</button>
      {notice.value && <span class="sb-notice">{notice.value}</span>}
    </div>
  );
}
