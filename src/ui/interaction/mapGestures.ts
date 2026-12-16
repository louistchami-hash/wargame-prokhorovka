/**
 * Gestes à la souris sur la carte (décision Q13 : souris et clavier) :
 * - glisser sur la carte (bouton gauche) ou bouton du milieu : déplacer la carte ;
 * - clic sur un pion : le sélectionner ; Maj + clic : l'ajouter ou le retirer ; clic dans le vide : tout désélectionner ;
 * - Maj + glisser : lasso ;
 * - double-clic sur une formation : l'ouvrir (montrer ses subordonnés) et les sélectionner ; sur un élément : sélectionner
 *   toute sa formation ; double-clic dans le vide : refermer les formations ouvertes ;
 * - survol d'une formation (avec un délai) ou Alt maintenu : l'ouvrir tant que le pointeur reste dans sa zone
 *   (hoverOpen.ts) ; un clic dans la zone, hors des pions, sélectionne la formation ouverte ;
 * - Échap : tout désélectionner et refermer.
 * Les ordres (glisser un pion, tracer une ligne au clic droit) arriveront au jalon 3.
 */
import type { UnitView } from "../../sim/scenario/unitViews";
import type { MapView } from "../../render/MapView";
import { addToSelection, closeAll, opened, selectOnly, toggleOpened, toggleSelected } from "../state";
import { createHoverOpener } from "./hoverOpen";

const CLICK_PX = 4;

export function attachMapGestures(view: MapView, el: HTMLElement, views: ReadonlyMap<string, UnitView>): void {
  const cam = view.camera;
  const hover = createHoverOpener(view, views);
  let gesture: { id: number; x0: number; y0: number; x: number; y: number; moved: boolean; lasso: { x: number; y: number }[] | null; pan: boolean } | null = null;
  const local = (e: MouseEvent): { x: number; y: number } => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return; // géré par cameraControls (glisser, pincer)
    if (e.button !== 0 && e.button !== 1) return;
    const p = local(e);
    hover.pause();
    gesture = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, moved: false, lasso: e.button === 0 && e.shiftKey ? [p] : null, pan: e.button === 1 };
    el.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  el.addEventListener("pointermove", (e) => {
    const p = local(e);
    if (!gesture) { if (e.pointerType !== "touch") hover.move(p.x, p.y, e.altKey); return; }
    if (e.pointerId !== gesture.id) return;
    if (!gesture.moved && Math.hypot(p.x - gesture.x0, p.y - gesture.y0) > CLICK_PX) {
      gesture.moved = true;
      if (!gesture.lasso) { gesture.pan = true; el.classList.add("dragging"); }
    }
    if (gesture.lasso) {
      const last = gesture.lasso[gesture.lasso.length - 1]!;
      if (Math.hypot(p.x - last.x, p.y - last.y) > 3) { gesture.lasso.push(p); view.drawLasso(gesture.lasso); }
    } else if (gesture.pan) {
      cam.panBy(p.x - gesture.x, p.y - gesture.y);
    }
    gesture.x = p.x;
    gesture.y = p.y;
  });
  const end = (e: PointerEvent): void => {
    if (!gesture || e.pointerId !== gesture.id) return;
    const g = gesture;
    gesture = null;
    el.classList.remove("dragging");
    if (g.lasso && g.moved) {
      const ids = view.counters.inPolygon(g.lasso);
      view.drawLasso(null);
      addToSelection(ids);
      return;
    }
    view.drawLasso(null);
    if (g.moved || e.button === 1) return;
    const hit = view.hitTest(g.x, g.y);
    // Clic dans la zone d'une formation ouverte au survol, hors des pions : on sélectionne la formation.
    const id = hit?.kind === "unit" ? hit.id : hover.innermostAt(g.x, g.y);
    if (id) {
      if (e.shiftKey) toggleSelected(id); else selectOnly([id]);
    } else if (!e.shiftKey) selectOnly([]);
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("dblclick", (e) => {
    const p = local(e);
    const hit = view.hitTest(p.x, p.y);
    if (hit?.kind !== "unit") { closeAll(); return; }
    const v = views.get(hit.id)!;
    if (!v.isLeaf) {
      // Ouvrir la formation et sélectionner ses subordonnés directs.
      if (!opened.value.has(hit.id)) toggleOpened(hit.id);
      selectOnly(v.children);
    } else {
      // Sélectionner toute la formation de l'élément (ses voisins affichés).
      const parent = v.ancestors[v.ancestors.length - 1];
      const siblings = parent ? views.get(parent)!.children.filter((c) => view.counters.visibleIds.has(c)) : [hit.id];
      selectOnly(siblings.length ? siblings : [hit.id]);
    }
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { selectOnly([]); closeAll(); hover.reset(); }
  });
  el.addEventListener("pointerleave", () => { if (!gesture) hover.reset(); });
  window.addEventListener("blur", () => hover.reset());
}
