/**
 * Gestes à la souris sur la carte (décision Q13 ; C §7 révisé le 2026-12-16) :
 * - glisser sur la carte (bouton gauche) ou bouton du milieu : déplacer la carte ;
 * - clic sur un pion : le sélectionner ; Maj + clic : l'ajouter ou le retirer ; clic dans le vide : tout désélectionner ;
 * - Maj + glisser : lasso ;
 * - glisser un pion : ordre de mouvement (chemin prévisualisé) ; la sélection suit si le pion en fait partie ;
 * - clic droit glissé EN BOUCLE : zone à défendre ; EN TRAIT : flèche d'attaque (pour la sélection). Touches de secours,
 *   maintenues pendant le tracé : Z = zone, A = attaque. Maj au relâcher : la zone franchit la Psel et les ravins ;
 * - L maintenue + clic droit glissé : ligne de front (outil de placement : les unités se répartissent le long du trait) ;
 * - R : mettre la sélection en réserve ;
 * - glisser une poignée de la zone d'un ordre « défendre » : l'élargir ou l'approfondir ;
 * - double-clic sur une formation : la garder ouverte et sélectionner ses subordonnés ;
 * - survol d'une formation (avec un délai) ou Alt maintenu : l'ouvrir tant que le pointeur reste dans sa zone ;
 * - Échap : annuler le geste en cours, sinon tout désélectionner et refermer.
 * Aucune règle ici : les ordres sont décomposés par le moteur (sim/game/plan.ts).
 */
import type { Vec2 } from "../../schema";
import type { MapView } from "../../render/MapView";
import { stretchZone, type Handle, type OrderLike } from "../../render/layers/orders";
import { dist, simplify } from "../../sim/core/geom";
import type { UnitView } from "../../sim/scenario/unitViews";
import { findPath } from "../../sim/systems/pathfind";
import { clockLabel, game, issueAttack, issueDefend, issueLine, issueMoveGroup, issueReserve, liveViews, notice, simContext, topLevel } from "../game";
import { speedFactor } from "../../sim/game/plan";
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
      // Heure d'arrivée estimée : temps de parcours / facteur de vitesse (état, nuit, contact).
      const minute = st.minute;
      const eta = r ? r.minutes / Math.max(0.2, speedFactor(ctx, st.units, leaf, minute)) : null;
      const label = eta !== null ? { text: `arrivée ≈ ${clockLabel(minute + Math.round(eta))} (${Math.round(eta)} min)`, at: to } : { text: "pas de chemin", at: to };
      view.setPreview({ paths: r ? [r.path] : [[from, to]], dests: [to, ...dests], invalid: !r, label });
    }, 80);
  };

  /** Touches de secours maintenues pendant un tracé : Z = zone, A = attaque. */
  let forced: "defend" | "attack" | "line" | null = null;
  window.addEventListener("keydown", (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (e.key === "z" || e.key === "Z") forced = "defend";
    if (e.key === "a" || e.key === "A") forced = "attack";
    if (e.key === "l" || e.key === "L") forced = "line";
    if ((e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey && !e.repeat) issueReserve(topLevel(selection.value, liveViews.value));
    if (gesture?.mode === "line") previewStroke(gesture.line!);
  });
  window.addEventListener("keyup", (e) => { if ("zZaAlL".includes(e.key)) forced = null; });

  /** Un tracé est une boucle si ses extrémités sont proches (au regard de sa longueur). */
  const isLoop = (pts: readonly Vec2[]): boolean => {
    if (pts.length < 4) return false;
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1]!, pts[i]!);
    const gap = dist(pts[0]!, pts[pts.length - 1]!);
    return gap < Math.max(60 / cam.scale, 0.25 * L);
  };
  const strokeKind = (pts: readonly Vec2[]): "defend" | "attack" | "line" => forced ?? (isLoop(pts) ? "defend" : "attack");
  const previewStroke = (pts: Vec2[]): void => {
    const targets = topLevel(selection.value, liveViews.value);
    view.setPreview({ paths: [], dests: [], stroke: pts, closed: strokeKind(pts) === "defend", invalid: targets.length === 0 });
  };

  /** Ordre « défendre » dont une poignée est tirée. */
  const orderOf = (h: Handle): OrderLike | undefined => game.value?.orders.find((o) => o.id === h.orderId) as OrderLike | undefined;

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
    if (!gesture) {
      if (e.pointerType !== "touch") {
        hover.move(p.x, p.y, e.altKey);
        const hit = view.hitTest(p.x, p.y);
        view.setHovered(hit?.kind === "unit" ? hit.id : null);
      }
      return;
    }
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
        if (dist(w, g.line![g.line!.length - 1]!) * cam.scale > 6) { g.line!.push(w); previewStroke(g.line!); }
        break;
      }
      case "stretch": {
        const o = orderOf(g.handle!);
        if (o?.zone && o.facing !== undefined) {
          const z = stretchZone(o.zone, o.facing, g.handle!.role, g.handle!.pos, world(p));
          view.setPreview({ paths: [], dests: [], order: { ...o, id: "apercu", zone: z, bands: [] } });
        }
        break;
      }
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
      const kind = strokeKind(g.line!);
      const pts = simplify(g.line!, 4 / cam.scale);
      const targets = topLevel(selection.value, liveViews.value);
      if (targets.length === 0) { notice.value = "Sélectionnez d'abord les unités à qui donner l'ordre."; return; }
      if (kind === "line") {
        if (pts.length < 2 || dist(pts[0]!, pts[pts.length - 1]!) < 150) return;
        issueLine(targets, pts);
      } else if (kind === "defend") {
        if (pts.length < 3) return;
        issueDefend(targets, pts, e.shiftKey);
      } else {
        if (pts.length < 2 || dist(pts[0]!, pts[pts.length - 1]!) < 150) return;
        issueAttack(targets, pts);
      }
      return;
    }
    if (g.mode === "stretch") {
      if (!g.moved) return;
      const o = orderOf(g.handle!);
      if (!o?.zone || o.facing === undefined) return;
      issueDefend([g.handle!.owner], stretchZone(o.zone, o.facing, g.handle!.role, g.handle!.pos, world({ x: g.x, y: g.y })));
      notice.value = g.handle!.role === "front" || g.handle!.role === "rear" ? "Zone approfondie ou raccourcie." : "Zone élargie ou resserrée.";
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
  el.addEventListener("pointerleave", () => { if (!gesture) { hover.reset(); view.setHovered(null); } });
  window.addEventListener("blur", () => hover.reset());
}
