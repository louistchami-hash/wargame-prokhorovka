/**
 * Barre de tour (jalon 4, tour simultané) : tour et heure, fin de la phase d'ordres, ordres du tour, journal, partie
 * (sauvegarde, chargement, export, import, recommencer) ; en dessous, les commandes de relecture du dernier tour.
 */
import { signal } from "@preact/signals";
import { useRef } from "preact/hooks";
import { cancelOrders, clockLabel, drafts, endTurn, hasLocalSave, lastReplay, loadLocal, loadSave, makeSave, notice, phase, resetGame, saveLocal, turnInfo } from "../game";
import { closeReplay, pause, play, playing, replayMinute, replayOpen, replayT, seek, speed, SPEEDS } from "../replay";
import { selection } from "../state";

export const showOrders = signal(false);
export const showJournal = signal(false);
const menu = signal(false);
/** Fenêtre d'échange (export : texte à copier ; import : texte à coller). */
const exchange = signal<null | "export" | "import">(null);

function download(text: string, name: string): void {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch { notice.value = "Téléchargement refusé : copiez le texte affiché."; }
}

function Exchange() {
  const area = useRef<HTMLTextAreaElement>(null);
  const mode = exchange.value;
  if (!mode) return null;
  const text = mode === "export" ? JSON.stringify(makeSave()) : "";
  const onFile = async (e: Event): Promise<void> => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    exchange.value = null;
    try { await loadSave(JSON.parse(await f.text())); } catch { notice.value = "Fichier illisible."; }
  };
  return (
    <div class="panel tb-exchange" role="dialog" aria-label={mode === "export" ? "Exporter la partie" : "Importer une partie"}>
      <div class="tb-ex-head">
        <b>{mode === "export" ? "Exporter la partie" : "Importer une partie"}</b>
        <button type="button" class="up-close" onClick={() => (exchange.value = null)} aria-label="Fermer">×</button>
      </div>
      {mode === "export"
        ? <p>Le fichier contient la graine et les ordres de chaque tour ; au chargement, le moteur rejoue la partie et vérifie les empreintes.</p>
        : <p>Choisissez un fichier exporté, ou collez son contenu ci-dessous.</p>}
      <textarea ref={area} readOnly={mode === "export"} value={text} rows={5} onFocus={(e) => mode === "export" && (e.target as HTMLTextAreaElement).select()} />
      <div class="tb-ex-actions">
        {mode === "export"
          ? <button type="button" onClick={() => download(text, `prokhorovka-tour-${turnInfo.value?.turn ?? 1}.json`)}>Télécharger le fichier</button>
          : <>
            <input type="file" accept=".json,application/json" onChange={(e) => void onFile(e)} />
            <button type="button" onClick={() => { const t = area.current?.value ?? ""; exchange.value = null; try { void loadSave(JSON.parse(t)); } catch { notice.value = "Texte illisible."; } }}>Charger le texte collé</button>
          </>}
      </div>
    </div>
  );
}

function ReplayRow() {
  const r = lastReplay.value;
  if (!r) return null;
  const open = replayOpen.value;
  return (
    <div class="tb-replay" role="group" aria-label="Relecture du dernier tour">
      <span class="tb-rp-title">Relecture {clockLabel(r.from)}–{clockLabel(r.to)}</span>
      <button type="button" class="tb-play" onClick={() => (playing.value ? pause() : play())} title={playing.value ? "Pause" : "Lecture"} aria-label={playing.value ? "Pause" : "Lecture"}>{playing.value ? "❚❚" : "▶"}</button>
      <input type="range" min={0} max={1000} value={Math.round(replayT.value * 1000)} onInput={(e) => { pause(); seek(Number((e.target as HTMLInputElement).value) / 1000); }} aria-label="Instant de la relecture" />
      <span class="tb-rp-clock">{clockLabel(replayMinute.value)}</span>
      <span class="tb-speeds" role="radiogroup" aria-label="Vitesse">
        {SPEEDS.map((s) => <button type="button" role="radio" aria-checked={speed.value === s} class={speed.value === s ? "on" : ""} onClick={() => (speed.value = s)}>{s === 0.5 ? "×½" : `×${s}`}</button>)}
      </span>
      {open && <button type="button" onClick={() => closeReplay()} title="Afficher l'état à la fin du tour">Fin de la relecture</button>}
    </div>
  );
}

export function TurnBar() {
  const t = turnInfo.value;
  if (!t) return null;
  const sel = selection.value;
  const busy = phase.value === "resolving";
  const n = drafts.value.length;
  return (
    <div class="panel sandbox-bar turn-bar" role="toolbar" aria-label="Tour">
      <div class="tb-row">
        <span class="sb-title" title="Tour simultané : les deux camps donnent leurs ordres, puis l'heure est résolue en 6 sous-pas de 10 minutes">Tour {Math.min(t.turn, t.turns)}/{t.turns}</span>
        <span class="sb-clock" title="Heure de Moscou">{clockLabel(t.from)}</span>
        {!t.over && <span class="tb-to">→ {clockLabel(t.to)}</span>}
        <button type="button" class="sb-step" disabled={busy || t.over} onClick={() => { closeReplay(); void endTurn(); }} title="Fin de la phase d'ordres : résoudre l'heure (Espace, ou N)">{busy ? "Résolution…" : t.over ? "Partie terminée" : "Exécuter le tour (Espace)"}</button>
        <span class="sb-sep" />
        <button type="button" class={showOrders.value ? "on" : ""} onClick={() => (showOrders.value = !showOrders.value)} title="Ordres du tour : délais, départ conditionnel, abandon">Ordres{n ? ` (${n})` : ""}</button>
        <button type="button" class={showJournal.value ? "on" : ""} onClick={() => (showJournal.value = !showJournal.value)} title="Journal des événements">Journal</button>
        {sel.length > 0 && <button type="button" onClick={() => cancelOrders(sel)} title="Retirer les ordres du tour des unités sélectionnées ; sans ordre du tour, leur donner l'ordre de halte">Annuler les ordres</button>}
        <span class="tb-menu">
          <button type="button" aria-haspopup="menu" aria-expanded={menu.value} onClick={() => (menu.value = !menu.value)}>Partie ▾</button>
          {menu.value && (
            <div class="panel tb-menu-list" role="menu" onClick={() => (menu.value = false)}>
              <button type="button" role="menuitem" onClick={() => saveLocal()}>Sauvegarder</button>
              <button type="button" role="menuitem" disabled={!hasLocalSave()} onClick={() => void loadLocal()}>Charger la sauvegarde</button>
              <button type="button" role="menuitem" onClick={() => (exchange.value = "export")}>Exporter…</button>
              <button type="button" role="menuitem" onClick={() => (exchange.value = "import")}>Importer…</button>
              <button type="button" role="menuitem" onClick={() => { closeReplay(); lastReplay.value = null; resetGame(); }}>Recommencer</button>
            </div>
          )}
        </span>
        {notice.value && <span class="sb-notice" title={notice.value}>{notice.value}</span>}
      </div>
      <ReplayRow />
      <Exchange />
    </div>
  );
}
