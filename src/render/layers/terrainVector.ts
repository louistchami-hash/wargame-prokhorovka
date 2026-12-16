/**
 * Couches vectorielles du terrain : zones (dessinées une fois, en mètres) et lignes / franchissements
 * (épaisseurs constantes à l'écran : redessinés quand le zoom change nettement).
 */
import { Container, Graphics } from "pixi.js";
import type { TerrainData, TerrainFeature, Vec2 } from "../../schema";
import { simplify } from "../../sim/core/geom/polyline";
import { AREA_ORDER, AREA_STYLE, LINE_ORDER, LINE_STYLE } from "../palette";

type Line = Extract<TerrainFeature, { kind: "line" }>;
type Area = Extract<TerrainFeature, { kind: "area" }>;
type Crossing = Extract<TerrainFeature, { kind: "crossing" }>;

const R = (p: Vec2): [number, number] => [p.x, -p.y]; // coordonnées de rendu

export function flat(ring: readonly Vec2[]): number[] {
  const out: number[] = [];
  for (const p of ring) out.push(p.x, -p.y);
  return out;
}

/** Découpe une polyligne en tirets (longueurs en unités monde). */
export function dashes(pts: readonly Vec2[], dash: number, gap: number): [Vec2, Vec2][] {
  const out: [Vec2, Vec2][] = [];
  let on = true;
  let left = dash;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1]!;
    const b = pts[i]!;
    let segLen = Math.hypot(b.x - a.x, b.y - a.y);
    while (segLen > 0) {
      const step = Math.min(left, segLen);
      const t = step / segLen;
      const m = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (on) out.push([a, m]);
      a = m;
      segLen -= step;
      left -= step;
      if (left <= 1e-9) { on = !on; left = on ? dash : gap; }
    }
  }
  return out;
}

/** Points régulièrement espacés le long d'une polyligne, avec la direction locale (unitaire). */
function ticks(pts: readonly Vec2[], spacing: number, offset = spacing / 2): { p: Vec2; d: Vec2 }[] {
  const out: { p: Vec2; d: Vec2 }[] = [];
  let next = offset;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l === 0) continue;
    const d = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    while (next <= acc + l) {
      const t = (next - acc) / l;
      out.push({ p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, d });
      next += spacing;
    }
    acc += l;
  }
  return out;
}

export class TerrainVectorLayer {
  readonly container = new Container();
  private readonly areas = new Graphics();
  private readonly lines = new Graphics();
  private builtScale = 0;
  private readonly lineFeatures: Line[];
  private readonly crossings: Crossing[];
  private readonly linesById: Map<string, Line>;

  constructor(private readonly terrain: TerrainData) {
    this.container.addChild(this.areas, this.lines);
    this.lineFeatures = terrain.features.filter((f): f is Line => f.kind === "line");
    this.crossings = terrain.features.filter((f): f is Crossing => f.kind === "crossing");
    this.linesById = new Map(this.lineFeatures.map((l) => [l.id, l]));
    this.drawAreas();
  }

  private drawAreas(): void {
    const g = this.areas;
    const areas = this.terrain.features.filter((f): f is Area => f.kind === "area");
    for (const type of AREA_ORDER) {
      const st = AREA_STYLE[type];
      if (!st) continue;
      for (const a of areas.filter((x) => x.type === type)) {
        const [outer, ...holes] = a.geometry;
        g.poly(flat(outer!)).fill({ color: st.fill, alpha: st.alpha });
        for (const h of holes) g.poly(flat(h)).cut();
      }
    }
  }

  /** Redessine lignes et symboles si l'échelle a changé d'un facteur > 1,4. Renvoie vrai si redessiné. */
  ensureScale(scale: number, force = false): boolean {
    if (!force && this.builtScale > 0 && Math.abs(Math.log(scale / this.builtScale)) < Math.log(1.4)) return false;
    this.builtScale = scale;
    const px = 1 / scale; // un pixel écran en mètres
    // Simplification à un demi-pixel : invisible à l'œil, divise le nombre de triangles au dézoom.
    const tol = 0.5 * px;
    const simp = (pts: readonly Vec2[]): Vec2[] => (pts.length > 3 ? simplify([...pts], tol) : [...pts]);
    // Espacements minimaux en mètres : bornent le nombre de hachures et de tirets aux forts zooms.
    const tickStep = Math.max(9 * px, 15);
    const dashLen = Math.max(6 * px, 6);
    const g = this.lines;
    g.clear();
    // Contours des zones (épaisseur écran constante)
    const areas = this.terrain.features.filter((f): f is Area => f.kind === "area");
    for (const type of AREA_ORDER) {
      const st = AREA_STYLE[type];
      if (!st?.edge) continue;
      for (const a of areas.filter((x) => x.type === type)) {
        const outer = simp([...a.geometry[0]!, a.geometry[0]![0]!]);
        if (st.dashed) {
          for (const [p, q] of dashes(outer, dashLen, dashLen * 0.66)) g.moveTo(...R(p)).lineTo(...R(q));
        } else {
          g.poly(flat(outer.slice(0, -1)));
        }
      }
      // Contours fins : jonctions en onglet (les jonctions arrondies multiplient les triangles).
      g.stroke({ width: (st.edgePx ?? 1) * px, color: st.edge, alpha: st.edgeAlpha ?? 1, join: "miter", cap: "butt" });
    }
    // Lignes
    for (const type of LINE_ORDER) {
      const st = LINE_STYLE[type];
      if (!st) continue;
      const feats = this.lineFeatures.filter((l) => l.type === type).map((l) => ({ ...l, geometry: simp(l.geometry) }));
      if (st.casing) {
        for (const l of feats) g.poly(flat(l.geometry), false);
        g.stroke({ width: (st.casingPx ?? st.px + 2) * px, color: st.casing, cap: "round", join: "round" });
      }
      for (const l of feats) g.poly(flat(l.geometry), false);
      g.stroke({ width: st.px * px, color: st.color, alpha: st.alpha ?? 1, cap: "round", join: "round" });
      if (type === "railway" || type === "rail_embankment") {
        // Voie ferrée : trait noir hachuré (miniatures).
        for (const l of feats) {
          for (const { p, d } of ticks(l.geometry, tickStep)) {
            const n = { x: -d.y * 3.2 * px, y: d.x * 3.2 * px };
            g.moveTo(p.x - n.x, -(p.y - n.y)).lineTo(p.x + n.x, -(p.y + n.y));
          }
        }
        g.stroke({ width: 1.2 * px, color: st.color });
      }
      if (type === "at_ditch") {
        // Fossé antichar : dents triangulaires d'un côté.
        for (const l of feats) {
          for (const { p, d } of ticks(l.geometry, Math.max(8 * px, 12))) {
            const n = { x: -d.y, y: d.x };
            const a = { x: p.x - d.x * 2.5 * px, y: p.y - d.y * 2.5 * px };
            const b = { x: p.x + d.x * 2.5 * px, y: p.y + d.y * 2.5 * px };
            const t = { x: p.x + n.x * 4 * px, y: p.y + n.y * 4 * px };
            g.poly([a.x, -a.y, t.x, -t.y, b.x, -b.y]);
          }
        }
        g.fill({ color: st.color });
      }
    }
    // Cadre de l'emprise jouable
    const b = this.terrain.bounds;
    g.rect(b.minX, -b.maxY, b.maxX - b.minX, b.maxY - b.minY).stroke({ width: 1.2 * px, color: 0x6f6f6f, alpha: 0.9 });
    // Franchissements
    for (const c of this.crossings) {
      const line = this.linesById.get(c.lineId);
      const dir = line ? localDirection(line.geometry, c.pos) : { x: 1, y: 0 };
      const n = { x: -dir.y, y: dir.x };
      if (c.type === "levelCrossing") continue; // implicite : route et voie ferrée se croisent
      const half = (c.type === "ford" ? 5 : 4.5) * px;
      const span = 3 * px;
      for (const s of [-1, 1]) {
        const o = { x: c.pos.x + dir.x * span * s, y: c.pos.y + dir.y * span * s };
        const a = { x: o.x - n.x * half, y: o.y - n.y * half };
        const b = { x: o.x + n.x * half, y: o.y + n.y * half };
        if (c.type === "ford") {
          for (const [p, q] of dashes([a, b], 1.6 * px, 1.2 * px)) g.moveTo(...R(p)).lineTo(...R(q));
        } else g.moveTo(...R(a)).lineTo(...R(b));
      }
      g.stroke({ width: (c.type === "ford" ? 1.3 : 1.6) * px, color: c.type === "ford" ? 0x1f5fa8 : 0x1c1c1c, alpha: 1 });
      if (c.type === "pontoon") {
        // Pont flottant : petits flotteurs.
        for (const s of [-0.5, 0.5]) g.circle(c.pos.x + n.x * half * s, -(c.pos.y + n.y * half * s), 1.3 * px);
        g.fill({ color: 0x1c1c1c });
      }
    }
    return true;
  }
}

function localDirection(pl: readonly Vec2[], p: Vec2): Vec2 {
  let best = Infinity;
  let dir = { x: 1, y: 0 };
  for (let i = 1; i < pl.length; i++) {
    const a = pl[i - 1]!;
    const b = pl[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    const qx = a.x + dx * t - p.x;
    const qy = a.y + dy * t - p.y;
    const d = qx * qx + qy * qy;
    if (d < best) { best = d; const l = Math.sqrt(l2); dir = { x: dx / l, y: dy / l }; }
  }
  return dir;
}
