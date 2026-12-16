/**
 * Barre du bac à sable (jalon 3) : heure de la partie, « Avancer de 10 min », annulation et retour au début. Les parts des
 * échelons viennent de la doctrine de chaque camp (scenario.json, design). Le tour simultané (WEGO) la remplacera au jalon 4.
 */
import { advance, cancelOrders, clockLabel, game, notice, resetGame } from "../game";
import { selection } from "../state";

export function SandboxBar() {
  const g = game.value;
  if (!g) return null;
  const moving = Object.keys(g.tasks).length;
  const sel = selection.value;
  return (
    <div class="panel sandbox-bar" role="toolbar" aria-label="Bac à sable">
      <span class="sb-title" title="Mode d'essai du mouvement : le tour simultané arrivera au jalon 4">Bac à sable</span>
      <span class="sb-clock" title="Heure de Moscou">{clockLabel(g.minute)}</span>
      <button type="button" class="sb-step" onClick={() => advance(10)} title="Tour suivant : exécuter les mouvements pendant 10 minutes (Espace, ou N)">Tour suivant (Espace)</button>
      <span class="sb-sep" />
      {sel.length > 0 && moving > 0 && <button type="button" onClick={() => cancelOrders(sel)} title="Arrêter les mouvements en cours des unités sélectionnées">Annuler les ordres</button>}
      {(g.minute > 0 || g.orders.length > 0) && <button type="button" onClick={() => resetGame()} title="Revenir à 05:00 et aux positions de départ">Recommencer</button>}
      {notice.value && <span class="sb-notice">{notice.value}</span>}
    </div>
  );
}
