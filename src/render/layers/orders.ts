/**
 * Ordres affichés à la SÉLECTION (C §7 et §12 révisés) : empreinte de défense avec ses échelons, flèches d'attaque
 * (premier échelon plein, second plus fin en tirets), chemins restants ; aperçus pendant un geste. Dessin dans le repère du
 * monde (mètres, y inversé). Les étiquettes, petites et à côté (jamais sur la flèche), sont rendues en espace écran par la
 * carte à partir de la liste renvoyée.
 */
import { Graphics } from "pixi.js";
import type { Vec2 } from "../../schema";
import { arrowOutline, dashSegments } from "../geometry/arrow";
import { ARROW_STYLE, FOOTPRINT_STYLE, ORDER_STYLE } from "../palette";

export interface TaskLike { orderId: string; dest: Vec2; path: Vec2[] }
export interface OrderLike {
  id: string; kind: string; target: string; side: string;
  zone?: Vec2[]; bands?: Vec2[][]; facing?: number; axis?: Vec2[]; dest?: Vec2;
}

export interface OrderPreview {
  paths: Vec2[][];
  dests: Vec2[];
  /** Tracé en cours (clic droit) ; `closed` : reconnu comme une zone. */
  stroke?: Vec2[];
  closed?: boolean;
  /** Ordre prévisualisé (zone découpée, flèche), dessiné comme un ordre sélectionné. */
  order?: OrderLike;
  invalid?: boolean;
  /** Texte près du curseur (heure d'arrivée estimée). */
  label?: { text: string; at: Vec2 };
}

/** Étiquette en espace écran : point monde, décalage en pixels. */
export interface Label { text: string; at: Vec2; dx: number; dy: number; align: "left" | "right" | "center" }

/** Poignées de l'empreinte de défense (C §6 révisé) : avant, arrière (profondeur), gauche, droite (largeur). */
export interface Handle { owner: string; orderId: string; role: "front" | "rear" | "left" | "right"; pos: Vec2 }

const R = (p: Vec2): [number, number] => [p.x, -p.y];
const flat = (pts: readonly Vec2[]): number[] => pts.flatMap((p) => [p.x, -p.y]);
const plen = (pts: readonly Vec2[]): number => pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1]!.x, p.y - pts[i - 1]!.y) : 0), 0);

/** Point et tangente à la distance d le long d'une polyligne. */
function along(pts: readonly Vec2[], d: number): { p: Vec2; t: Vec2 } {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (acc + l >= d && l > 0) {
      const k = (d - acc) / l;
      return { p: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, t: { x: (b.x - a.x) / l, y: (b.y - a.y) / l } };
    }
    acc += l;
  }
  const a = pts[pts.length - 2] ?? pts[0]!, b = pts[pts.length - 1]!;
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { p: { ...b }, t: { x: (b.x - a.x) / l, y: (b.y - a.y) / l } };
}

/** Partie d'une polyligne entre deux distances. */
function sliceLine(pts: readonly Vec2[], d0: number, d1: number): Vec2[] {
  const out = [along(pts, d0).p];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    acc += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
    if (acc > d0 && acc < d1) out.push({ ...pts[i]! });
  }
  out.push(along(pts, d1).p);
  return out;
}

/** Morceaux d'un segment à l'intérieur d'un polygone. */
function clipSegment(a: Vec2, b: Vec2, ring: readonly Vec2[]): [Vec2, Vec2][] {
  const ts: number[] = [0, 1];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!, q = ring[(i + 1) % ring.length]!;
    const d = (b.x - a.x) * (q.y - p.y) - (b.y - a.y) * (q.x - p.x);
    if (Math.abs(d) < 1e-12) continue;
    const t = ((p.x - a.x) * (q.y - p.y) - (p.y - a.y) * (q.x - p.x)) / d;
    const u = ((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / d;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
  }
  ts.sort((x, y) => x - y);
  const inside = (p: Vec2): boolean => {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const pi = ring[i]!, pj = ring[j]!;
      if ((pi.y > p.y) !== (pj.y > p.y) && p.x < pi.x + ((p.y - pi.y) * (pj.x - pi.x)) / (pj.y - pi.y)) c = !c;
    }
    return c;
  };
  const out: [Vec2, Vec2][] = [];
  for (let k = 1; k < ts.length; k++) {
    const t0 = ts[k - 1]!, t1 = ts[k]!;
    const m = { x: a.x + (b.x - a.x) * ((t0 + t1) / 2), y: a.y + (b.y - a.y) * ((t0 + t1) / 2) };
    if (inside(m)) out.push([{ x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 }, { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 }]);
  }
  return out;
}

/**
 * Axe du second échelon : part derrière le premier et suit le même axe jusqu'à 60 % de sa longueur, décalé sur le côté de
 * `offset` (à droite du sens de marche) pour rester une flèche distincte.
 */
export function secondEchelonAxis(axis: readonly Vec2[], offset = 0): Vec2[] {
  const L = plen(axis);
  if (L <= 0) return [];
  const t0 = along(axis, 0).t;
  const pts = [{ x: axis[0]!.x - t0.x * L * 0.12, y: axis[0]!.y - t0.y * L * 0.12 }, ...sliceLine(axis, 0, L * 0.6)];
  if (!offset) return pts;
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: p.x + ((b.y - a.y) / l) * offset, y: p.y - ((b.x - a.x) / l) * offset };
  });
}

export class OrderLayer {
  readonly g = new Graphics();

  /**
   * Dessine les ordres `orders` (ceux des unités sélectionnées), les chemins restants, l'aperçu éventuel.
   * `px` : un pixel écran en mètres. Renvoie les étiquettes à afficher.
   */
  draw(orders: readonly { o: OrderLike; strong: boolean }[], paths: readonly { pts: Vec2[]; strong: boolean }[], preview: OrderPreview | null, px: number): Label[] {
    const g = this.g;
    g.clear();
    const labels: Label[] = [];
    // Chemins restants : discrets pour toutes les unités en mouvement, plus marqués pour la sélection.
    for (const { pts: p, strong } of paths) {
      if (p.length < 2) continue;
      for (const [a, b] of dashSegments(p, 6 * px, 4 * px, false)) g.moveTo(...R(a)).lineTo(...R(b));
      g.stroke({ color: ORDER_STYLE.path, width: (strong ? 1.8 : 1.2) * px, alpha: strong ? 0.85 : 0.4 });
    }
    // Ordres en cours : discrets (sans étiquettes) pour les unités non sélectionnées.
    for (const { o, strong } of orders) {
      if (strong) continue;
      const discard: Label[] = [];
      this.drawOrder(o, px, discard, 0.4);
    }
    for (const { o, strong } of orders) if (strong) this.drawOrder(o, px, labels, 1);
    if (preview) {
      const col = preview.invalid ? 0xc0281c : ORDER_STYLE.preview;
      if (preview.stroke && preview.stroke.length > 1) {
        g.poly(flat(preview.stroke), !!preview.closed);
        g.stroke({ color: col, width: 2.2 * px, alpha: 0.85, join: "round", cap: "round" });
      }
      if (preview.order) this.drawOrder(preview.order, px, labels, 1);
      if (preview.label) labels.push({ text: preview.label.text, at: preview.label.at, dx: 14, dy: -14, align: "left" });
      for (const p of preview.paths) {
        if (p.length < 2) continue;
        for (const [a, b] of dashSegments(p, 8 * px, 5 * px, false)) g.moveTo(...R(a)).lineTo(...R(b));
        g.stroke({ color: col, width: 2.2 * px, alpha: 0.95 });
      }
      for (const d of preview.dests) g.circle(d.x, -d.y, 3.5 * px);
      if (preview.dests.length) g.fill({ color: col, alpha: 0.85 });
    }
    return labels;
  }

  private drawOrder(o: OrderLike, px: number, labels: Label[], alpha: number): void {
    const g = this.g;
    const A = alpha;
    if (o.kind === "defend" && o.zone && o.zone.length > 2) {
      g.poly(flat(o.zone), true).fill({ color: FOOTPRINT_STYLE.fill, alpha: FOOTPRINT_STYLE.fillAlpha * A });
      for (const [a, b] of dashSegments(o.zone, 7 * px, 4 * px)) g.moveTo(...R(a)).lineTo(...R(b));
      g.stroke({ color: FOOTPRINT_STYLE.edge, width: FOOTPRINT_STYLE.edgePx * px * (A < 1 ? 0.7 : 1), alpha: 0.9 * A });
      const nb = (o.bands ?? []).length;
      const names = nb === 2 ? ["1er échelon", "2e échelon", "réserve"] : nb === 1 ? ["1er échelon", "réserve"] : [];
      for (const band of o.bands ?? []) {
        for (const [a, b] of clipSegment(band[0]!, band[band.length - 1]!, o.zone)) for (const [c, d] of dashSegments([a, b], 3 * px, 4 * px, false)) g.moveTo(...R(c)).lineTo(...R(d));
        g.stroke({ color: FOOTPRINT_STYLE.edge, width: FOOTPRINT_STYLE.bandPx * px, alpha: 0.6 * A });
      }
      if (names.length && o.facing !== undefined) {
        // Chaque échelon est nommé au milieu de sa bande de profondeur, au bord latéral de l'empreinte, à l'extérieur.
        const r = (o.facing * Math.PI) / 180;
        const f = { x: Math.sin(r), y: Math.cos(r) };
        const sd = { x: f.y, y: -f.x }; // à droite en regardant l'ennemi
        const A = (p: Vec2): number => p.x * f.x + p.y * f.y;
        const W = (p: Vec2): number => p.x * sd.x + p.y * sd.y;
        const amax = Math.max(...o.zone.map(A));
        const amin = Math.min(...o.zone.map(A));
        const cuts = [amax, ...(o.bands ?? []).map((bd) => A({ x: (bd[0]!.x + bd[bd.length - 1]!.x) / 2, y: (bd[0]!.y + bd[bd.length - 1]!.y) / 2 })), amin];
        names.forEach((name, k) => {
          const hi = cuts[k]!, lo = cuts[k + 1]!;
          const inBand = o.zone!.filter((p) => A(p) <= hi && A(p) >= lo);
          if (!inBand.length) return;
          const edge = inBand.reduce((m, p) => (W(p) > W(m) ? p : m));
          const mid = (hi + lo) / 2;
          const at = { x: edge.x + f.x * (mid - A(edge)), y: edge.y + f.y * (mid - A(edge)) };
          const right = sd.x >= 0;
          labels.push({ text: name, at, dx: right ? 10 : -10, dy: 0, align: right ? "left" : "right" });
        });
      }
    }
    if (o.kind === "attack" && o.axis && o.axis.length > 1) {
      const st = ARROW_STYLE[o.side as "DE" | "SU"] ?? ARROW_STYLE.DE;
      const second = secondEchelonAxis(o.axis, (ARROW_STYLE.first.width0Px / 2 + ARROW_STYLE.second.width0Px / 2 + 10) * px);
      this.arrow(second, ARROW_STYLE.second, st, px, true, A);
      this.arrow(o.axis, ARROW_STYLE.first, st, px, false, A);
      // Étiquettes à côté des flèches, du côté gauche de la première et droit de la seconde.
      const L1 = plen(o.axis);
      const m1 = along(o.axis, L1 * 0.5);
      const off1 = (ARROW_STYLE.first.width0Px / 2 + 10) * px;
      labels.push({ text: "1er échelon", at: { x: m1.p.x - m1.t.y * off1, y: m1.p.y + m1.t.x * off1 }, dx: 0, dy: 0, align: "center" });
      if (second.length > 1) {
        const L2 = plen(second);
        const m2 = along(second, L2 * 0.45);
        const off2 = (ARROW_STYLE.second.width0Px / 2 + 10) * px;
        labels.push({ text: "2e échelon", at: { x: m2.p.x + m2.t.y * off2, y: m2.p.y - m2.t.x * off2 }, dx: 0, dy: 0, align: "center" });
      }
    }
  }

  private arrow(axis: readonly Vec2[], w: { width0Px: number; width1Px: number; alpha: number }, st: { fill: number; edge: number }, px: number, dashed: boolean, A = 1): void {
    const g = this.g;
    const poly = arrowOutline(axis, { width0: w.width0Px * px, width1: w.width1Px * px, headLength: ARROW_STYLE.headLength, headWidth: ARROW_STYLE.headWidth });
    if (poly.length < 3) return;
    // Ombre légère (décalée de quelques pixels vers le bas à droite).
    const sh = ARROW_STYLE.shadow;
    if (A >= 1) g.poly(poly.flatMap((p) => [p.x + sh.dx * px, -p.y + sh.dy * px]), true).fill({ color: 0x000000, alpha: dashed ? sh.alpha * 0.5 : sh.alpha });
    g.poly(flat(poly), true).fill({ color: st.fill, alpha: w.alpha * A });
    if (dashed) {
      for (const [a, b] of dashSegments(poly, 6 * px, 4 * px)) g.moveTo(...R(a)).lineTo(...R(b));
      g.stroke({ color: st.edge, width: ARROW_STYLE.edgePx * px, alpha: 0.9 * A });
    } else {
      g.poly(flat(poly), true).stroke({ color: st.edge, width: ARROW_STYLE.edgePx * px, alpha: 0.95 * A, join: "round" });
    }
  }
}

/** Poignées de l'empreinte d'un ordre « défendre » : extrêmes avant, arrière, gauche, droite (selon le cap). */
export function footprintHandles(owner: string, o: OrderLike): Handle[] {
  if (o.kind !== "defend" || !o.zone || o.zone.length < 3 || o.facing === undefined) return [];
  const r = (o.facing * Math.PI) / 180;
  const f = { x: Math.sin(r), y: Math.cos(r) };
  const s = { x: -f.y, y: f.x };
  let cx = 0, cy = 0;
  for (const p of o.zone) { cx += p.x; cy += p.y; }
  const c = { x: cx / o.zone.length, y: cy / o.zone.length };
  const pick = (dir: Vec2): Vec2 => o.zone!.reduce((best, p) => ((p.x - c.x) * dir.x + (p.y - c.y) * dir.y > (best.x - c.x) * dir.x + (best.y - c.y) * dir.y ? p : best));
  return [
    { owner, orderId: o.id, role: "front", pos: pick(f) },
    { owner, orderId: o.id, role: "rear", pos: pick({ x: -f.x, y: -f.y }) },
    { owner, orderId: o.id, role: "left", pos: pick({ x: -s.x, y: -s.y }) },
    { owner, orderId: o.id, role: "right", pos: pick(s) },
  ];
}

/**
 * Empreinte étirée par une poignée : les points sont déplacés le long de l'axe de la poignée (profondeur ou largeur),
 * proportionnellement à leur distance au bord opposé, qui reste fixe.
 */
export function stretchZone(zone: readonly Vec2[], facing: number, role: Handle["role"], from: Vec2, to: Vec2): Vec2[] {
  const r = (facing * Math.PI) / 180;
  const f = { x: Math.sin(r), y: Math.cos(r) };
  const s = { x: -f.y, y: f.x };
  const dir = role === "front" ? f : role === "rear" ? { x: -f.x, y: -f.y } : role === "right" ? s : { x: -s.x, y: -s.y };
  const proj = (p: Vec2): number => p.x * dir.x + p.y * dir.y;
  const min = Math.min(...zone.map(proj));
  const max = Math.max(...zone.map(proj));
  const span = Math.max(1, max - min);
  const delta = proj(to) - proj(from);
  const k = Math.max(0.2, (span + delta) / span);
  return zone.map((p) => {
    const t = proj(p) - min;
    const d = t * (k - 1);
    return { x: p.x + dir.x * d, y: p.y + dir.y * d };
  });
}

