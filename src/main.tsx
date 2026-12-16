/**
 * Point d'entrée du client. Jalon 3 : carte, ordre de bataille en zoom sémantique, sélection, panneau d'unité, ordres de
 * mouvement et lignes à tenir, fronts, liens au QG, bac à sable.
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
import { advance, game, initGame, issue, liveViews, simContext, unitStatus } from "./ui/game";
import { InfluenceModel } from "./sim/systems/influence";
import { EchelonBar } from "./ui/panels/EchelonBar";
import { SandboxBar } from "./ui/panels/SandboxBar";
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
  initGame(createContext({ scenario: data.scenario, terrain: data.terrain, defsById: data.defsById, views: data.views, catalog: data.catalog }), data.states, data.defs);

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
  // Partie (bac à sable) → carte : positions, fronts, liens, ordres planifiés, poignées.
  let lastTrails: unknown = null;
  effect(() => {
    const g = game.value;
    if (!g) return;
    // Après un pas de temps, les pions suivent leurs trajectoires minute par minute.
    const trails = g.trails && g.trails !== lastTrails ? g.trails : undefined;
    lastTrails = g.trails ?? null;
    view.setLive(g.units, liveViews.value, trails);
    view.setTasks(g.tasks, g.orders);
  });
  const sc = simContext();
  view.setInfluence(new InfluenceModel(data.terrain, sc.zoneGrid, sc.zoneBarriers, data.defsById, data.catalog));
  effect(() => view.setCounterStatus(unitStatus.value));
  effect(() => view.setLayers(layers.value));
  window.addEventListener("keydown", (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    // Espace : tour suivant (aujourd'hui, avancer de 10 minutes) ; N en secours.
    if (e.key === " " || e.code === "Space") { e.preventDefault(); if (!e.repeat) advance(10); }
    else if (e.key === "n" || e.key === "N") advance(10);
  });

  const barHost = document.createElement("div");
  host.appendChild(barHost);
  render(<><EchelonBar /><SandboxBar /></>, barHost);
  const panelHost = document.createElement("div");
  panelHost.className = "panel-host";
  host.appendChild(panelHost);
  const actions: PanelActions = {
    show: (id: string): void => {
      const v = liveViews.value.get(id);
      if (v) view.camera.centerOn(v.pos.x, v.pos.y, v.def.level >= 4 ? 0.3 : v.def.level === 3 ? 0.2 : 0);
    },
  };
  const LivePanel = () => {
    const g = game.value;
    return <UnitPanel data={{ ...data, states: g?.units ?? data.states, views: liveViews.value }} tasks={g?.tasks ?? {}} actions={actions} />;
  };
  render(<LivePanel />, panelHost);

  // Repère pour les tests de fumée et le débogage.
  Object.assign(window, { __map: view, __data: data, __game: { game, issue, advance, liveViews, unitStatus } });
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
