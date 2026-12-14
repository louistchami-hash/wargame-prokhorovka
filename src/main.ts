/**
 * Point d'entrée du client. Jalon 0 : une scène Pixi vide, plein écran.
 */
import { Application } from "pixi.js";

async function main(): Promise<void> {
  const host = document.getElementById("app");
  if (!host) throw new Error("#app introuvable");

  const app = new Application();
  await app.init({
    resizeTo: host,
    background: "#eef0e4", // fond clair de carte topographique (partie C §12)
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio || 1,
  });
  host.appendChild(app.canvas);

  // Repère pour les tests de fumée et le débogage.
  (window as unknown as { __pixiApp?: Application }).__pixiApp = app;
}

main().catch((err: unknown) => {
  console.error(err);
});
