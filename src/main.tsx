/**
 * Point d'entrée du client. Jalon 4 : carte, ordre de bataille en zoom sémantique, sélection, panneau d'unité, ordres à
 * la souris, tour simultané résolu par le worker, relecture, journal, ordres conditionnels, sauvegarde.
 */
// Pixi sans eval : nécessaire sous une politique de sécurité stricte (aperçu publié sur claude.ai).
import "pixi.js/unsafe-eval";
import "./ui/styles.css";
import { effect } from "@preact/signals";
import { render } from "preact";
import { loadScenarioData } from "./client/scenarioData";
import { MapView } from "./render/MapView";
import { attachCameraControls } from "./ui/interaction/cameraControls";
import { attachMapGestures } from "./ui/interaction/mapGestures";
import { mountLegend } from "./ui/panels/legend";
import { mountFpsMeter, mountHeader, mountHelp, mountScaleBar, mountTooltip, unitTooltip } from "./ui/panels/mapChrome";
import { createContext } from "./sim/game/context";
import { advance, currentHash, effectiveInitiative, ownInitiative, setInitiative, displayTasks, drafts, endTurn, game, initGame, issue, lastReplay, liveViews, loadSave, makeSave, phase, simContext, unitStatus } from "./ui/game";
import { closeReplay, playing, replayOpen, replayT, startReplay } from "./ui/replay";
import { JournalPanel } from "./ui/panels/JournalPanel";
import { OrdersPanel } from "./ui/panels/OrdersPanel";
import { TurnBar } from "./ui/panels/TurnBar";
import { InfluenceModel } from "./sim/systems/influence";
import { EchelonBar } from "./ui/panels/EchelonBar";
import { UnitPanel, type PanelActions } from "./ui/panels/UnitPanel";
import { ancestorsOf, echelonLock, effectiveOpened, layers, selection } from "./ui/state";

async function main(): Promise<void> {
  const host = document.getElementById("app");
  if (!host) throw new Error("#app introuvable");
  const loading = document.createElement("div");
  loading.className = "loading";
  loading.textContent = "Chargement de la carte…";
  host.appendChild(loading);

  if (import.meta.env.MODE === "preview" && !(globalThis as { PIXI?: unknown }).PIXI) {
    throw new Error("la bibliothèque graphique (Pixi) n'a pas pu être chargée depuis cdn.jsdelivr.net. Vérifiez la connexion et rechargez la page.");
  }
  // Police embarquée, sauf dans l'aperçu publié (Google Fonts, voir vite.config.ts).
  if (import.meta.env.MODE !== "preview") await import("./ui/fonts");
  // Les polices doivent être chargées avant de créer les textes Pixi.
  await Promise.all(["400 12px", "700 12px", "italic 400 12px", "italic 700 12px"].map((f) => document.fonts.load(`${f} "Roboto Condensed"`)));
  const data = await loadScenarioData();
  const view = await MapView.create(host, data);
  loading.remove();
  const init = { scenario: data.scenario, terrain: data.terrain, defsById: data.defsById, views: data.views, catalog: data.catalog };
  initGame(createContext(init), data.states, data.defs, init);

  attachCameraControls(view, view.app.canvas);
  attachMapGestures(view, view.app.canvas, data.views);
  mountHeader(host, "Prokhorovka · 12 juillet 1943", "Ordre de bataille au matin du 12 juillet · positions provisoires");
  mountLegend(host);
  mountScaleBar(host, view);
  mountHelp(host);
  mountTooltip(host, view, (id) => unitTooltip(id, data.views, data.defsById, unitStatus.value.get(id), game.value));
  mountFpsMeter(host, view);

  // État d'interface → carte (la carte ne dépend pas de Preact).
  effect(() => view.setSelection(new Set(selection.value)));
  ancestorsOf.get = (id) => data.views.get(id)?.ancestors ?? [];
  effect(() => view.setOpened(effectiveOpened.value));
  effect(() => view.setLockedLevel(echelonLock.value));
  // Partie → carte : positions de fin de tour, liens, ordres et chemins (y compris ceux en transmission), poignées.
  effect(() => {
    const g = game.value;
    if (!g) return;
    view.setLive(g.units, liveViews.value);
    view.setTasks(displayTasks.value, g.orders);
  });
  // Relecture : un nouveau tour résolu démarre la relecture ; les commandes déplacent les pions sur leurs trajectoires.
  let shownReplay: unknown = null;
  effect(() => {
    const r = lastReplay.value;
    if (r && r !== shownReplay) { shownReplay = r; startReplay(); }
  });
  let replayOnMap: unknown = null;
  effect(() => {
    const r = lastReplay.value;
    const open = replayOpen.value;
    const t = replayT.value;
    if (r && open) {
      if (!view.replaying || replayOnMap !== r) { view.startReplay(r.trails, t); replayOnMap = r; }
      view.seekReplay(t);
    } else if (view.replaying) { view.endReplay(); replayOnMap = null; }
  });
  const sc = simContext();
  view.setInfluence(new InfluenceModel(data.terrain, sc.zoneGrid, sc.zoneBarriers, data.defsById, data.catalog));
  effect(() => view.setCounterStatus(unitStatus.value));
  effect(() => view.setLayers(layers.value));
  window.addEventListener("keydown", (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    // Espace : fin de la phase d'ordres (N en secours). Pendant la relecture, Espace la termine d'abord.
    const next = (): void => { if (replayOpen.value && (playing.value || replayT.value < 1)) closeReplay(); else advance(); };
    if (e.key === " " || e.code === "Space") { e.preventDefault(); if (!e.repeat) next(); }
    else if ((e.key === "n" || e.key === "N") && !e.ctrlKey && !e.metaKey) next();
  });

  const barHost = document.createElement("div");
  host.appendChild(barHost);
  render(<><EchelonBar /><TurnBar /></>, barHost);
  const panelHost = document.createElement("div");
  panelHost.className = "panel-host";
  host.appendChild(panelHost);
  const actions: PanelActions = {
    show: (id: string): void => {
      const v = liveViews.value.get(id);
      if (v) view.camera.centerOn(v.pos.x, v.pos.y, v.def.level >= 4 ? 0.3 : v.def.level === 3 ? 0.2 : 0);
    },
    initiative: { own: ownInitiative, effective: effectiveInitiative, set: (id, level) => setInitiative(id, level as "none" | "limited" | "broad" | null) },
  };
  const LivePanel = () => {
    const g = game.value;
    return <UnitPanel data={{ ...data, states: g?.units ?? data.states, views: liveViews.value }} tasks={displayTasks.value} actions={actions} />;
  };
  render(<LivePanel />, panelHost);
  const sideHost = document.createElement("div");
  host.appendChild(sideHost);
  render(<><OrdersPanel /><JournalPanel locate={(p) => view.camera.centerOn(p.x, p.y)} /></>, sideHost);

  // Repère pour les tests de fumée et le débogage.
  Object.assign(window, { __map: view, __data: data, __game: { game, displayTasks, issue, advance, endTurn, drafts, phase, lastReplay, liveViews, unitStatus, currentHash, makeSave, loadSave, replayT, replayOpen, closeReplay } });
}

main().catch((err: unknown) => {
  console.error(err);
  const host = document.getElementById("app");
  if (host) {
    host.innerHTML = "";
    const p = document.createElement("div");
    p.className = "loading error";
    p.textContent = `Erreur au chargement : ${err instanceof Error ? err.message : String(err)}`;
    host.appendChild(p);
  }
});
