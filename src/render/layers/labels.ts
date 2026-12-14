/**
 * Étiquettes des lieux (espace écran, taille constante) : bourg, villages, sovkhozes, cotes, rivière, ravins, bois.
 * Priorités et seuils de zoom, évitement simple des chevauchements. Affichage seulement.
 */
import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import type { NamedPlace, TerrainData, TerrainFeature, Vec2 } from "../../schema";
import type { Camera } from "../camera";
import { FONT, LABEL } from "../palette";

export interface HoverInfo { title: string; lines: string[] }

interface Item {
  text: Text;
  marker?: Graphics;
  anchor: Vec2;
  /** Décalage écran du texte par rapport au point d'ancrage. */
  dx: number;
  dy: number;
  minScale: number;
  priority: number;
  info: HoverInfo;
  rotate?: number;
}

const KIND_FR: Record<string, string> = { town: "bourg", village: "village", sovkhoz: "sovkhoz (ferme d'État)", kolkhoz: "kolkhoze", height: "cote", station: "gare", other: "lieu" };
const CONF_FR: Record<string, string> = { A: "A (archives)", B: "B (synthèse)", C: "C (estimation)", design: "paramètre de jeu" };

function style(size: number, opts: Partial<TextStyleOptions> = {}): TextStyleOptions {
  return {
    fontFamily: FONT, fontSize: size, fill: LABEL.ink,
    stroke: { color: LABEL.halo, width: Math.max(2.5, size * 0.28), join: "round" },
    ...opts,
  };
}

/** Boîte englobante écran d'un texte à partir de sa position, de son ancre, de sa taille et de sa rotation. */
function textBox(t: Text): { x0: number; y0: number; x1: number; y1: number } {
  const w = t.width;
  const h = t.height;
  const ax = t.anchor.x * w;
  const ay = t.anchor.y * h;
  const c = Math.cos(t.rotation);
  const s = Math.sin(t.rotation);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [px, py] of [[-ax, -ay], [w - ax, -ay], [w - ax, h - ay], [-ax, h - ay]] as const) {
    const x = t.x + px * c - py * s;
    const y = t.y + px * s + py * c;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

export class LabelLayer {
  readonly container = new Container();
  private readonly items: Item[] = [];
  private visible: { item: Item; box: { x0: number; y0: number; x1: number; y1: number } }[] = [];

  constructor(terrain: TerrainData) {
    const areasWithName = new Set(terrain.features.filter((f) => f.kind === "area" && f.name).map((f) => f.name));
    for (const p of terrain.places) this.addPlace(p, areasWithName.has(p.name));
    const psel = terrain.features.find((f) => f.kind === "line" && f.type === "river");
    if (psel?.kind === "line") this.addRiver(psel);
    for (const f of terrain.features) {
      if (f.kind === "area" && f.type === "balka") this.addAreaLabel(f, "balka");
      if (f.kind === "area" && f.type === "wood" && f.name && f.name !== "Bois") this.addAreaLabel(f, "wood");
    }
    this.items.sort((a, b) => a.priority - b.priority);
    for (const it of this.items) {
      if (it.marker) this.container.addChild(it.marker);
      this.container.addChild(it.text);
    }
  }

  private provLine(p: { prov: { confidence: string; note?: string | undefined } }): string {
    return `Position : ${CONF_FR[p.prov.confidence] ?? p.prov.confidence}`;
  }

  private addPlace(p: NamedPlace, hasArea: boolean): void {
    const ru = p.names?.ru;
    const info: HoverInfo = {
      title: p.name,
      lines: [ru ? `${ru}` : "", KIND_FR[p.kind] ?? p.kind, this.provLine(p)].filter(Boolean),
    };
    if (p.kind === "height") {
      const marker = new Graphics().poly([0, -6, 5.5, 3.5, -5.5, 3.5]).fill({ color: LABEL.height }).stroke({ color: 0xffffff, width: 1.2 });
      const text = new Text({ text: String(p.elevation_m ?? p.name), style: style(12, { fontWeight: "700", fill: LABEL.height }) });
      text.anchor.set(0, 0.5);
      this.items.push({ text, marker, anchor: p.pos, dx: 8, dy: 0, minScale: 0, priority: 1, info });
      return;
    }
    const town = p.kind === "town";
    const sovkhoz = p.kind === "sovkhoz";
    const battle = p.prov.confidence !== "C" || ["Krasny Oktiabr", "Kozlovka", "Bogoroditskoye", "Yudinka"].includes(p.name);
    const text = new Text({
      text: p.name,
      style: style(town ? 16 : sovkhoz ? 12 : 12, { fontWeight: town || sovkhoz ? "700" : "400", fontStyle: sovkhoz ? "italic" : "normal" }),
    });
    let marker: Graphics | undefined;
    if (!hasArea) {
      // Village disparu ou sans emprise : simple point.
      marker = new Graphics().circle(0, 0, 3).fill({ color: 0x6e6a65 }).stroke({ color: 0xffffff, width: 1 });
      text.anchor.set(0, 0.5);
    } else text.anchor.set(0.5, 0.5);
    this.items.push({
      text, marker, anchor: p.pos, dx: marker ? 6 : 0, dy: 0,
      minScale: town || sovkhoz || battle ? 0 : 0.07,
      priority: town ? 0 : sovkhoz ? 2 : battle ? 3 : 5,
      info,
    });
  }

  private addRiver(line: Extract<TerrainFeature, { kind: "line" }>): void {
    const pts = line.geometry;
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
    for (const frac of [0.28, 0.55, 0.8]) {
      let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]!;
        const b = pts[i]!;
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        if (acc + l >= total * frac) {
          const t = (total * frac - acc) / l;
          let ang = Math.atan2(-(b.y - a.y), b.x - a.x);
          if (ang > Math.PI / 2) ang -= Math.PI;
          if (ang < -Math.PI / 2) ang += Math.PI;
          const text = new Text({ text: line.name ?? "Psel", style: style(13, { fontStyle: "italic", fontWeight: "700", fill: LABEL.water }) });
          text.anchor.set(0.5, 1.15);
          this.items.push({
            text, anchor: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, dx: 0, dy: 0, minScale: 0, priority: 4, rotate: ang,
            info: { title: line.name ?? "Rivière", lines: [line.names?.ru ?? "", "rivière : infranchissable aux véhicules hors ponts et gués"].filter(Boolean) },
          });
          break;
        }
        acc += l;
      }
    }
  }

  private addAreaLabel(a: Extract<TerrainFeature, { kind: "area" }>, kind: "balka" | "wood"): void {
    const ring = a.geometry[0]!;
    // Point d'ancrage : sommet médian de l'anneau projeté sur le centre (suffisant pour des formes allongées).
    let cx = 0;
    let cy = 0;
    for (const p of ring) { cx += p.x; cy += p.y; }
    const anchor = { x: cx / ring.length, y: cy / ring.length };
    const text = new Text({
      text: a.name ?? "",
      style: style(11, { fontStyle: "italic", fill: kind === "balka" ? 0x6b5427 : 0x3f6b2c }),
    });
    text.anchor.set(0.5, 0.5);
    this.items.push({
      text, anchor, dx: 0, dy: 0, minScale: kind === "balka" ? 0.16 : 0.12, priority: 6,
      info: { title: a.name ?? "", lines: [a.names?.ru ?? "", kind === "balka" ? "ravin : obstacle aux blindés, couvert pour l'infanterie" : "bois", this.provLine(a)].filter(Boolean) },
    });
  }

  /** Place les étiquettes pour la vue courante. */
  layout(cam: Camera, obstacles: readonly { x0: number; y0: number; x1: number; y1: number }[] = []): void {
    this.visible = [];
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = [...obstacles];
    const nObs = obstacles.length;
    // Les étiquettes prioritaires (bourg, cotes) n'évitent que les pions ; les autres évitent tout.
    const overlaps = (b: { x0: number; y0: number; x1: number; y1: number }, onlyObstacles: boolean): boolean =>
      (onlyObstacles ? placed.slice(0, nObs) : placed).some((p) => p.x0 < b.x1 && b.x0 < p.x1 && p.y0 < b.y1 && b.y0 < p.y1);
    for (const it of this.items) {
      const s = cam.worldToScreen(it.anchor.x, it.anchor.y);
      const onScreen = s.x > -100 && s.y > -40 && s.x < cam.viewW + 100 && s.y < cam.viewH + 40;
      let show = onScreen && cam.scale >= it.minScale;
      it.text.rotation = it.rotate ?? 0;
      if (it.marker) it.marker.position.set(s.x, s.y);
      let box = { x0: 0, y0: 0, x1: 0, y1: 0 };
      if (show) {
        // Positions candidates : nominale, puis au-dessus et au-dessous (étiquettes sans rotation).
        const cands: [number, number][] = it.rotate !== undefined ? [[0, 0]] : [[0, 0], [0, -15], [0, 15]];
        // Étiquette à droite d'un repère : essayer aussi à gauche.
        if (it.marker && it.text.anchor.x === 0) cands.push([-(it.text.width + 2 * it.dx), 0]);
        show = false;
        for (const [ox, oy] of cands) {
          it.text.position.set(s.x + it.dx + ox, s.y + it.dy + oy);
          // Boîte calculée directement (getBounds() lirait des transformations pas encore mises à jour).
          const b = textBox(it.text);
          box = { x0: b.x0 - 2, y0: b.y0 - 1, x1: b.x1 + 2, y1: b.y1 + 1 };
          if (it.marker) box = { x0: Math.min(box.x0, s.x - 6), y0: Math.min(box.y0, s.y - 6), x1: Math.max(box.x1, s.x + 6), y1: Math.max(box.y1, s.y + 6) };
          if (!overlaps(box, it.priority <= 1)) { show = true; break; }
        }
      } else it.text.position.set(s.x + it.dx, s.y + it.dy);
      it.text.visible = show;
      if (it.marker) it.marker.visible = onScreen && (show || it.priority <= 1);
      if (show) { placed.push(box); this.visible.push({ item: it, box }); }
    }
  }

  hitTest(x: number, y: number): HoverInfo | null {
    for (let i = this.visible.length - 1; i >= 0; i--) {
      const { item, box } = this.visible[i]!;
      if (x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1) return item.info;
    }
    return null;
  }

  get count(): { total: number; visible: number } {
    return { total: this.items.length, visible: this.visible.length };
  }
}
