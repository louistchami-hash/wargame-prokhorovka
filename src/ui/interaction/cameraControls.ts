/**
 * Contrôles de la caméra (souris et clavier, décision Q13) :
 * glisser (bouton gauche ou milieu) = déplacer ; molette = zoomer sous le curseur ;
 * flèches = déplacer ; + / − = zoomer ; Origine (ou 0) = vue d'ensemble.
 * Les gestes d'ordres (glisser une unité, tracer une ligne au clic droit) arriveront aux jalons 2 et 3.
 */
import type { MapView } from "../../render/MapView";

export function attachCameraControls(view: MapView, el: HTMLElement): void {
  const cam = view.camera;
  let drag: { id: number; x: number; y: number } | null = null;
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    el.setPointerCapture(e.pointerId);
    el.classList.add("dragging");
    e.preventDefault();
  });
  el.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    cam.panBy(e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  const end = (e: PointerEvent): void => {
    if (drag && e.pointerId === drag.id) {
      drag = null;
      el.classList.remove("dragging");
    }
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = el.getBoundingClientRect();
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    const factor = Math.min(2, Math.max(0.5, Math.exp((-e.deltaY * unit) * 0.0016)));
    cam.zoomAt(e.clientX - r.left, e.clientY - r.top, factor, true);
  }, { passive: false });
  el.addEventListener("contextmenu", (e) => e.preventDefault());

  const held = new Set<string>();
  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) { held.add(e.key); e.preventDefault(); }
    else if (e.key === "+" || e.key === "=") cam.zoomAt(cam.viewW / 2, cam.viewH / 2, 1.5, true);
    else if (e.key === "-" || e.key === "_") cam.zoomAt(cam.viewW / 2, cam.viewH / 2, 1 / 1.5, true);
    else if (e.key === "Home" || e.key === "0") cam.fit(undefined, true);
  });
  window.addEventListener("keyup", (e) => held.delete(e.key));
  window.addEventListener("blur", () => held.clear());
  view.onFrame = (dt) => {
    if (held.size === 0) return;
    const v = 0.9 * dt; // pixels écran par milliseconde
    let dx = 0;
    let dy = 0;
    if (held.has("ArrowLeft")) dx += v;
    if (held.has("ArrowRight")) dx -= v;
    if (held.has("ArrowUp")) dy += v;
    if (held.has("ArrowDown")) dy -= v;
    cam.panBy(dx, dy);
  };
}
