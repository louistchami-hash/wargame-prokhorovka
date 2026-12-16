/**
 * Ordres planifiés et aperçus (partie C §7) : chemins restants, lignes à tenir, réserve ; aperçu du chemin pendant un glisser
 * et de la ligne pendant un tracé, avec la répartition calculée par le QG. Dessin dans le repère de rendu du monde (mètres,
 * y inversé), redessiné quand l'état, l'aperçu ou nettement l'échelle changent.
 */
import { Graphics } from "pixi.js";
import type { Vec2 } from "../../schema";
import { ORDER_STYLE } from "../palette";

type Pt = { x: number; y: number };

export interface PlannedOrders {
  /** Chemins restants à afficher (pion affiché → destination). */
  paths: { pts: Vec2[]; strong: boolean }[];
  /** Lignes à tenir en cours d'exécution. */
  lines: Vec2[][];
}

export interface OrderPreview {
  paths: Vec2[][];
  /** Destinations des éléments (petits points). */
  dests: Vec2[];
  line?: Vec2[];
  assignments?: Vec2[][];
  reserve?: Vec2[];
  /** Poignée en cours de déplacement : nouvelle ligne du front. */
  stretch?: Vec2[];
  invalid?: boolean;
}

function arrowHead(g: Graphics, a: Pt, b: Pt, size: number): void {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 1) return;
  const ux = (b.x - a.x) / L;
  const uy = (b.y - a.y) / L;
  g.poly([b.x, b.y, b.x - ux * size - uy * size * 0.55, b.y - uy * size + ux * size * 0.55, b.x - ux * size + uy * size * 0.55, b.y - uy * size - ux * size * 0.55]);
}

function dashedPolyline(g: Graphics, pts: readonly Pt[], dash: number, gap: number): void {
  let on = true;
  let left = dash;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1]!;
    const b = pts[i]!;
    let L = Math.hypot(b.x - a.x, b.y - a.y);
    while (L > 0) {
      const s = Math.min(left, L);
      const t = s / L;
      const m = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (on) g.moveTo(a.x, a.y).lineTo(m.x, m.y);
      a = m; L -= s; left -= s;
      if (left <= 1e-6) { on = !on; left = on ? dash : gap; }
    }
  }
}

export class OrderLayer {
  readonly g = new Graphics();

  /** `toScreen` : repère de dessin ; `k` : taille d'un pixel écran dans ce repère (1 en espace écran). */
  draw(planned: PlannedOrders, preview: OrderPreview | null, toScreen: (p: Vec2) => Pt, k = 1): void {
    const g = this.g;
    g.clear();
    for (const l of planned.lines) {
      const s = l.map(toScreen);
      g.moveTo(s[0]!.x, s[0]!.y);
      for (const p of s.slice(1)) g.lineTo(p.x, p.y);
      g.stroke({ color: ORDER_STYLE.hold, width: 6 * k, alpha: 0.22, cap: "round", join: "round" });
    }
    for (const p of planned.paths) {
      const s = p.pts.map(toScreen);
      if (s.length < 2) continue;
      dashedPolyline(g, s, 6 * k, 4 * k);
      g.stroke({ color: ORDER_STYLE.path, width: (p.strong ? 2 : 1.3) * k, alpha: p.strong ? 0.9 : 0.55 });
      arrowHead(g, s[s.length - 2]!, s[s.length - 1]!, (p.strong ? 9 : 7) * k);
      g.fill({ color: ORDER_STYLE.path, alpha: p.strong ? 0.9 : 0.55 });
    }
    if (!preview) return;
    const col = preview.invalid ? 0xc0281c : ORDER_STYLE.preview;
    if (preview.line && preview.line.length > 1) {
      const s = preview.line.map(toScreen);
      g.moveTo(s[0]!.x, s[0]!.y);
      for (const p of s.slice(1)) g.lineTo(p.x, p.y);
      g.stroke({ color: col, width: 3 * k, alpha: 0.85, cap: "round", join: "round" });
    }
    (preview.assignments ?? []).forEach((seg, i) => {
      const s = seg.map(toScreen);
      if (s.length < 2) return;
      g.moveTo(s[0]!.x, s[0]!.y);
      for (const p of s.slice(1)) g.lineTo(p.x, p.y);
      g.stroke({ color: i % 2 ? 0x2f7d32 : 0x0b63ce, width: 7 * k, alpha: 0.5, cap: "butt" });
      for (const p of [s[0]!, s[s.length - 1]!]) g.circle(p.x, p.y, 2.5 * k);
      g.fill({ color: 0x222222, alpha: 0.8 });
    });
    if (preview.stretch && preview.stretch.length > 1) {
      const s = preview.stretch.map(toScreen);
      g.moveTo(s[0]!.x, s[0]!.y);
      for (const p of s.slice(1)) g.lineTo(p.x, p.y);
      g.stroke({ color: col, width: 5 * k, alpha: 0.75, cap: "round" });
    }
    for (const path of preview.paths) {
      const s = path.map(toScreen);
      if (s.length < 2) continue;
      dashedPolyline(g, s, 8 * k, 5 * k);
      g.stroke({ color: col, width: 2.4 * k, alpha: 0.95 });
      arrowHead(g, s[s.length - 2]!, s[s.length - 1]!, 11 * k);
      g.fill({ color: col, alpha: 0.95 });
    }
    for (const d of preview.dests) {
      const p = toScreen(d);
      g.circle(p.x, p.y, 3.5 * k);
    }
    g.fill({ color: col, alpha: 0.8 });
    for (const r of preview.reserve ?? []) {
      const p = toScreen(r);
      g.rect(p.x - 4 * k, p.y - 4 * k, 8 * k, 8 * k);
    }
    g.fill({ color: ORDER_STYLE.reserve, alpha: 0.85 });
  }
}

/** Poignées d'étirement des fronts (C §6.2) : un rond à chaque extrémité. */
export interface Handle { owner: string; end: 0 | 1; pos: Vec2; other: Vec2; kind: "front" | "order" }

export function drawHandles(g: Graphics, handles: readonly Handle[], toScreen: (p: Vec2) => Pt): void {
  for (const h of handles) {
    const p = toScreen(h.pos);
    g.circle(p.x, p.y, 6);
  }
  g.fill({ color: ORDER_STYLE.handle, alpha: 1 }).stroke({ color: ORDER_STYLE.handleEdge, width: 2 });
}

/** Tâche telle que l'affichage la lit (sous-ensemble de sim/game/plan.ts). */
export interface TaskLike { orderId: string; dest: Vec2; path: Vec2[] }
export interface OrderLike { id: string; kind: string; line?: Vec2[] }

/**
 * Ordres planifiés à dessiner pour les pions affichés : chemin restant d'un élément, flèche d'une formation vers la
 * destination moyenne de ses éléments, lignes à tenir encore en cours.
 */
export function computePlanned(
  visible: ReadonlySet<string>,
  views: ReadonlyMap<string, { isLeaf: boolean; leaves: string[]; ancestors: string[]; pos: Vec2 }>,
  tasks: Readonly<Record<string, TaskLike>>,
  orders: readonly OrderLike[],
  selected: ReadonlySet<string>,
  displayed: (id: string) => Vec2 | null,
): PlannedOrders {
  const paths: PlannedOrders["paths"] = [];
  for (const id of [...visible].sort()) {
    const v = views.get(id);
    if (!v) continue;
    const strong = selected.has(id) || v.ancestors.some((a) => selected.has(a));
    const from = displayed(id) ?? v.pos;
    if (v.isLeaf) {
      const t = tasks[id];
      if (t && t.path.length) paths.push({ pts: [from, ...t.path], strong });
      continue;
    }
    let x = 0;
    let y = 0;
    let n = 0;
    for (const l of v.leaves) {
      const t = tasks[l];
      if (t) { x += t.dest.x; y += t.dest.y; n++; }
    }
    if (n) paths.push({ pts: [from, { x: x / n, y: y / n }], strong });
  }
  const active = new Set(Object.values(tasks).map((t) => t.orderId));
  const lines = orders.filter((o) => o.kind === "hold" && o.line && active.has(o.id)).map((o) => o.line!);
  return { paths, lines };
}
