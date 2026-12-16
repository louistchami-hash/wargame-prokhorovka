/**
 * Gestes à la souris sur la carte (décision Q13 : souris et clavier ; C §6.2 et §7) :
 * - glisser sur la carte (bouton gauche) ou bouton du milieu : déplacer la carte ;
 * - clic sur un pion : le sélectionner ; Maj + clic : l'ajouter ou le retirer ; clic dans le vide : tout désélectionner ;
 * - Maj + glisser : lasso ;
 * - glisser un pion : ordre de mouvement (chemin prévisualisé) ; si le pion fait partie de la sélection, toute la
 *   sélection se déplace d'autant ;
 * - clic droit glissé : ligne à tenir pour la sélection (répartition automatique, réserve) ;
 * - glisser une poignée au bout d'un front : l'étirer ou le compresser ;
 * - double-clic sur une formation : la garder ouverte et sélectionner ses subordonnés ; sur un élément : sélectionner
 *   toute sa formation ; double-clic dans le vide : refermer les formations ouvertes ;
 * - survol d'une formation (avec un délai) ou Alt maintenu : l'ouvrir tant que le pointeur reste dans sa zone
 *   (hoverOpen.ts) ; un clic dans la zone, hors des pions, sélectionne la formation ouverte ;
 * - Échap : annuler le geste en cours, sinon tout désélectionner et refermer.
 * Aucune règle ici : les ordres sont décomposés par le moteur (sim/game/plan.ts).
 */
import type { Vec2 } from "../../schema";
import type { MapView } from "../../render/MapView";
import type { Handle } from "../../render/layers/orders";
import { dist, simplify } from "../../sim/core/geom";
import { planHold } from "../../sim/game/plan";
import type { UnitView } from "../../sim/scenario/unitViews";
import { frontageRange } from "../../sim/systems/front";
import { findPath } from "../../sim/systems/pathfind";
import { game, issue, issueHoldGroup, issueMoveGroup, liveViews, notice, reserveFraction, simContext, topLevel } from "../game";
import { addToSelection, closeAll, opened, selectOnly, selection, toggleOpened, toggleSelected } from "../state";
import { createHoverOpener } from "./hoverOpen";

const CLICK_PX = 4;
const DRAG_PX = 7;
type Pt = { x: number; y: number };

type Gesture = {
  id: number; button: number; x0: number; y0: number; x: number; y: number; moved: boolean;
  mode: "pan" | "lasso" | "unit" | "line" | "stretch";
  lasso?: Pt[];
  unit?: string;
  line?: Vec2[];
  handle?: Handle;
};

export function attachMapGestures(view: MapView, el: HTMLElement, views: ReadonlyMap<string, UnitView>): void {
  const cam = view.camera;
  const hover = createHoverOpener(view, views);
  let gesture: Gesture | null = null;
  let previewTimer: ReturnType<typeof setTimeout> | undefined;
  const local = (e: MouseEvent): Pt => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const world = (p: Pt): Vec2 => cam.screenToWorld(p.x, p.y);

  /** Unités que déplace le glisser du pion `id` : la sélection s'il en fait partie, sinon lui seul. */
  const dragTargets = (id: string): string[] => (selection.value.includes(id) ? topLevel(selection.value, liveViews.value) : [id]);

  /** Aperçu du mouvement : chemin du pion glissé (recalculé au plus 12 fois par seconde), destinations des autres. */
  const previewMove = (g: Gesture): void => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (gesture !== g || !g.unit) return;
      const ctx = simContext();
      const st = game.value!;
      const lv = liveViews.value;
      const v = lv.get(g.unit)!;
      const from = v.pos;
      const to = world({ x: g.x, y: g.y });
      const delta = { x: to.x - from.x, y: to.y - from.y };
      const leaf = v.isLeaf ? g.unit : (v.leaves.find((l) => ctx.defsById.get(l)!.isHQ) ?? v.leaves[0]!);
      const r = findPath(ctx.grid(ctx.mobilityOf(leaf, st.units[leaf]!)), from, to);
      const dests = dragTargets(g.unit).filter((t) => t !== g.unit).map((t) => {
        const p = lv.get(t)!.pos;
        return { x: p.x + delta.x, y: p.y + delta.y };
      });
      view.setPreview({ paths: r ? [r.path] : [[from, to]], dests: [to, ...dests], invalid: !r });
    }, 80);
  };

  /** Aperçu de la ligne : tracé, puis répartition calculée par le QG quand la sélection est une seule unité. */
  const previewLine = (line: Vec2[], final: boolean): void => {
    const targets = topLevel(selection.value, liveViews.value);
    if (!final || targets.length !== 1 || line.length < 2) { view.setPreview({ paths: [], dests: [], line, invalid: targets.length === 0 }); return; }
    const plan = planHold(simContext(), game.value!.units, targets[0]!, line, "apercu", reserveFraction.value);
    view.setPreview({
      paths: [], dests: [], line, assignments: [...plan.assignments.values()],
      reserve: plan.reserve.map((id) => plan.tasks.get(id)?.dest).filter((p): p is Vec2 => !!p),
    });
  };

  /** Nouvelle ligne de front d'une poignée tirée : l'autre bout reste fixe ; longueur bornée pour un élément. */
  const stretchLine = (h: Handle, cursor: Vec2): Vec2[] => {
    let p = cursor;
    if (h.kind === "front") {
      const ctx = simContext();
      const r = frontageRange(ctx.defsById.get(h.owner)!, "defend", ctx.scenario.scale.levels);
      const L = dist(h.other, cursor);
      const k = L > 0 ? Math.min(r.max, Math.max(r.min, L)) / L : 1;
      p = { x: h.other.x + (cursor.x - h.other.x) * k, y: h.other.y + (cursor.y - h.other.y) * k };
    }
    return h.end === 0 ? [p, h.other] : [h.other, p];
  };

  const cancelGesture = (): void => {
    gesture = null;
    clearTimeout(previewTimer);
    view.setPreview(null);
    view.drawLasso(null);
    el.classList.remove("dragging", "ordering");
  };

  el.addEventListener("contextmenu", (e) => e.preventDefault());
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return; // géré par cameraControls (glisser, pincer)
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    const p = local(e);
    hover.pause();
    const base = { id: e.pointerId, button: e.button, x0: p.x, y0: p.y, x: p.x, y: p.y, moved: false };
    if (e.button === 2) gesture = { ...base, mode: "line", line: [world(p)] };
    else if (e.button === 1) gesture = { ...base, mode: "pan" };
    else if (e.shiftKey) gesture = { ...base, mode: "lasso", lasso: [p] };
    else {
      const h = view.hitHandle(p.x, p.y);
      const hit = h ? null : view.hitTest(p.x, p.y);
      if (h) gesture = { ...base, mode: "stretch", handle: h };
      else if (hit?.kind === "unit") gesture = { ...base, mode: "unit", unit: hit.id };
      else gesture = { ...base, mode: "pan" };
    }
    el.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  el.addEventListener("pointermove", (e) => {
    const p = local(e);
    if (!gesture) { if (e.pointerType !== "touch") hover.move(p.x, p.y, e.altKey); return; }
    const g = gesture;
    if (e.pointerId !== g.id) return;
    const dx = p.x - g.x;
    const dy = p.y - g.y;
    g.x = p.x;
    g.y = p.y;
    if (!g.moved && Math.hypot(p.x - g.x0, p.y - g.y0) > (g.mode === "unit" ? DRAG_PX : CLICK_PX)) {
      g.moved = true;
      if (g.mode === "pan") el.classList.add("dragging");
      if (g.mode === "unit" || g.mode === "line" || g.mode === "stretch") el.classList.add("ordering");
    }
    if (!g.moved) return;
    switch (g.mode) {
      case "pan": cam.panBy(dx, dy); break;
      case "lasso": {
        const last = g.lasso![g.lasso!.length - 1]!;
        if (Math.hypot(p.x - last.x, p.y - last.y) > 3) { g.lasso!.push(p); view.drawLasso(g.lasso!); }
        break;
      }
      case "unit": previewMove(g); break;
      case "line": {
        const w = world(p);
        if (dist(w, g.line![g.line!.length - 1]!) * cam.scale > 6) { g.line!.push(w); previewLine(g.line!, false); }
        break;
      }
      case "stretch": view.setPreview({ paths: [], dests: [], stretch: stretchLine(g.handle!, world(p)) }); break;
    }
  });

  const end = (e: PointerEvent): void => {
    if (!gesture || e.pointerId !== gesture.id) return;
    const g = gesture;
    cancelGesture();
    if (e.type === "pointercancel") return;
    if (g.mode === "lasso" && g.moved) { addToSelection(view.counters.inPolygon(g.lasso!)); return; }
    if (g.mode === "unit" && g.moved) {
      const from = liveViews.value.get(g.unit!)!.pos;
      const to = world({ x: g.x, y: g.y });
      issueMoveGroup(dragTargets(g.unit!), { x: to.x - from.x, y: to.y - from.y });
      if (!selection.value.includes(g.unit!)) selectOnly([g.unit!]);
      return;
    }
    if (g.mode === "line") {
      if (!g.moved) return;
      const line = simplify(g.line!, 4 / cam.scale);
      if (line.length < 2 || dist(line[0]!, line[line.length - 1]!) < 100) return;
      const targets = topLevel(selection.value, liveViews.value);
      if (targets.length === 0) { notice.value = "Sélectionnez d'abord les unités qui doivent tenir la ligne."; return; }
      previewLine(line, true);
      issueHoldGroup(targets, line);
      setTimeout(() => { if (!gesture) view.setPreview(null); }, 1500);
      return;
    }
    if (g.mode === "stretch") {
      if (!g.moved) return;
      const h = g.handle!;
      issue({ kind: "hold", target: h.owner, line: stretchLine(h, world({ x: g.x, y: g.y })), reserveFraction: reserveFraction.value });
      notice.value = "Front étiré ou compressé.";
      return;
    }
    if (g.moved || g.button !== 0) return;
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
      // Garder la formation ouverte et sélectionner ses subordonnés directs.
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
    if (e.key !== "Escape") return;
    if (gesture) { cancelGesture(); return; }
    selectOnly([]);
    closeAll();
    hover.reset();
  });
  el.addEventListener("pointerleave", () => { if (!gesture) hover.reset(); });
  window.addEventListener("blur", () => hover.reset());
}
