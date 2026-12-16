/**
 * Point d'entrée du client. Jalon 2 : carte, ordre de bataille complet en zoom sémantique, sélection, panneau d'unité.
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
import { EchelonBar } from "./ui/panels/EchelonBar";
import { UnitPanel } from "./ui/panels/UnitPanel";
import { ancestorsOf, echelonLock, effectiveOpened, selection } from "./ui/state";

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

  attachCameraControls(view, view.app.canvas);
  attachMapGestures(view, view.app.canvas, data.views);
  mountHeader(host, "Prokhorovka · 12 juillet 1943", "Ordre de bataille au matin du 12 juillet · positions provisoires");
  mountLegend(host);
  mountScaleBar(host, view);
  mountHelp(host);
  mountTooltip(host, view, (id) => unitTooltip(id, data.views, data.defsById));
  mountFpsMeter(host, view);

  // État d'interface → carte (la carte ne dépend pas de Preact).
  effect(() => view.setSelection(new Set(selection.value)));
  ancestorsOf.get = (id) => data.views.get(id)?.ancestors ?? [];
  effect(() => view.setOpened(effectiveOpened.value));
  effect(() => view.setLockedLevel(echelonLock.value));
  const barHost = document.createElement("div");
  host.appendChild(barHost);
  render(<EchelonBar />, barHost);
  const panelHost = document.createElement("div");
  panelHost.className = "panel-host";
  host.appendChild(panelHost);
  const actions = {
    show: (id: string): void => {
      const v = data.views.get(id);
      if (v) view.camera.centerOn(v.pos.x, v.pos.y, v.def.level >= 4 ? 0.3 : v.def.level === 3 ? 0.2 : 0);
    },
  };
  render(<UnitPanel data={data} actions={actions} />, panelHost);

  // Repère pour les tests de fumée et le débogage.
  Object.assign(window, { __map: view, __data: data });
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
