/**
 * Point d'entrée du client. Jalon 1 : carte de la bataille, pions des corps et divisions, légende.
 */
// Pixi sans eval : nécessaire sous une politique de sécurité stricte (aperçu publié sur claude.ai).
import "pixi.js/unsafe-eval";
import "./ui/styles.css";
import { loadScenarioData } from "./client/scenarioData";
import { MapView } from "./render/MapView";
import { attachCameraControls } from "./ui/interaction/cameraControls";
import { mountLegend } from "./ui/panels/legend";
import { mountFpsMeter, mountHeader, mountHelp, mountScaleBar, mountTooltip } from "./ui/panels/mapChrome";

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
  mountHeader(host, "Prokhorovka · 12 juillet 1943", "Carte du scénario · positions des formations provisoires");
  mountLegend(host);
  mountScaleBar(host, view);
  mountHelp(host);
  mountTooltip(host, view);
  mountFpsMeter(host, view);

  // Repère pour les tests de fumée et le débogage.
  (window as unknown as { __map?: MapView }).__map = view;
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
