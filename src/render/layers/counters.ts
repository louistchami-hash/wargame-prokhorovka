/**
 * Pions OTAN de toute la hiérarchie, en espace écran (taille constante par niveau), avec zoom sémantique animé :
 * le niveau affiché suit l'échelle (ZOOM_TIERS) ; une formation ouverte par double-clic montre ses subordonnés.
 * Éclatement : les subordonnés partent de la position de la formation ; regroupement : ils y reviennent en s'effaçant.
 * Affichage seulement : la coupe et les positions viennent de sim/scenario/unitViews.
 */
import { BitmapFont, BitmapText, Container, Graphics, Sprite, type Renderer, type Texture } from "pixi.js";
import type { UnitDef, Vec2 } from "../../schema";
import { nearestVisible, visibleUnits, type UnitView } from "../../sim/scenario/unitViews";
import type { Camera } from "../camera";
import { BADGE, COUNTER, COUNTER_INK, COUNTER_SIZE, FONT, LOCK_TIERS, SELECTION_COLOR, SIDE_FILL, tierForScale } from "../palette";

/** État affiché sur un pion (C §12 révisé) : 0 à 5 points de force, 2 pastilles au plus (alertes d'abord). */
export interface CounterStatus { pips: number; badges: string[] }
const ALERT_BADGES = new Set(["⊘", "!"]);
import { drawCounter } from "../symbols/nato";

const FONT_NAME = "pion";
const ANIM_MS = 340;
const ease = (t: number): number => 1 - (1 - t) ** 3;

/** Police bitmap des pions (gras, halo blanc) : beaucoup de textes, un seul atlas. À appeler après le chargement des polices. */
export function installCounterFont(): void {
  BitmapFont.install({
    name: FONT_NAME,
    style: { fontFamily: FONT, fontSize: 32, fontWeight: "700", fill: COUNTER_INK, stroke: { color: 0xffffff, width: 7, join: "round" } },
    chars: [[" ", "~"], "éèêëàâäçùûüôöîïÉÈÀÇ«»’–—·°≡⊘"],
    resolution: 2,
  });
}

interface Node {
  id: string;
  root: Container;
  outline: Graphics;
  w: number;
  h: number;
  from: Vec2;
  to: Vec2;
  t: number;
  alphaFrom: number;
  alphaTo: number;
  leaving: boolean;
  /** Durée de l'animation en cours (ms). */
  dur: number;
  /** Trajectoire suivie pendant l'animation (mouvement réel minute par minute), sinon trajet direct from → to. */
  path: Vec2[] | null;
  /** Flèche de direction de marche (cap en degrés, 0 = nord), affichée tant que l'unité se déplace. */
  march: Graphics;
  /** État sur le pion : points de force et pastilles. */
  statusG: Graphics;
  badgeTexts: BitmapText[];
  nameWidth: number;
  motherWidth: number;
}

/** Formation mère affichée sur le côté : la division pour un élément plus petit, sinon le parent direct. */
export function motherFormation(def: UnitDef, defsById: ReadonlyMap<string, UnitDef>): string | null {
  let p = def.originalParentId ? defsById.get(def.originalParentId) : undefined;
  if (!p) return null;
  if (def.level > 2) while (p && p.level > 2 && p.originalParentId) p = defsById.get(p.originalParentId);
  return p ? p.shortName : null;
}

export class CounterLayer {
  readonly container = new Container();
  private readonly nodes = new Map<string, Node>();
  private readonly textures = new Map<string, Texture>();
  private visible = new Set<string>();
  private level = -1;
  private opened: ReadonlySet<string> = new Set();
  private selected: ReadonlySet<string> = new Set();
  private dirtyCut = true;
  /** Échelon verrouillé (null : il suit le zoom). */
  private lockedLevel: number | null = null;
  private status: ReadonlyMap<string, CounterStatus> = new Map();
  tierLabel = "";
  /** Incrémenté à chaque nouvelle coupe (pions affichés). */
  cutVersion = 0;

  constructor(
    private readonly renderer: Renderer,
    private views: ReadonlyMap<string, UnitView>,
    private readonly defsById: ReadonlyMap<string, UnitDef>,
  ) {
    this.container.sortableChildren = true;
  }

  setOpened(ids: ReadonlySet<string>): void {
    this.opened = ids;
    this.dirtyCut = true;
  }

  /** Nouvelles positions (bac à sable) : les pions affichés glissent de leur place actuelle à la nouvelle. */
  setViews(views: ReadonlyMap<string, UnitView>, animMs = 700): void {
    this.views = views;
    for (const id of this.visible) {
      const n = this.nodes.get(id);
      const v = views.get(id);
      if (!n || !v || n.leaving) continue;
      const k = ease(n.t);
      n.from = { x: n.from.x + (n.to.x - n.from.x) * k, y: n.from.y + (n.to.y - n.from.y) * k };
      n.to = v.pos;
      n.path = null;
      n.alphaFrom = n.alphaTo;
      n.t = 0;
      n.dur = animMs;
    }
    this.dirtyCut = true;
  }

  /**
   * Relecture (jalon 4) : chaque pion affiché suit sa trajectoire de l'heure, à l'instant `f` (0 à 1) choisi par les
   * commandes de relecture ; pas d'avance automatique.
   */
  setManual(trails: ReadonlyMap<string, Vec2[]>, f: number): void {
    for (const id of this.visible) {
      const n = this.nodes.get(id);
      const v = this.views.get(id);
      if (!n || !v || n.leaving) continue;
      const tr = trails.get(id);
      if (tr && tr.length > 1) { n.path = tr; n.from = tr[0]!; n.to = tr[tr.length - 1]!; }
      else { n.path = null; n.from = v.pos; n.to = v.pos; }
      n.alphaFrom = n.alphaTo;
      n.t = f;
      n.dur = Infinity;
    }
  }

  /** Instant de la relecture (0 à 1). */
  seek(f: number): void {
    for (const n of this.nodes.values()) if (!Number.isFinite(n.dur) && !n.leaving) n.t = f;
  }

  /** Position monde actuellement affichée d'un pion (pendant une animation). */
  displayedWorld(id: string): Vec2 | null {
    const n = this.nodes.get(id);
    if (!n || !this.visible.has(id)) return null;
    return this.at(n);
  }

  /** Position animée : le long de la trajectoire (vitesse uniforme dans le temps), sinon de from à to. */
  private at(n: Node): Vec2 {
    if (n.path && n.path.length > 1) {
      const f = Math.min(1, Math.max(0, n.t)) * (n.path.length - 1);
      const i = Math.min(n.path.length - 2, Math.floor(f));
      const u = f - i;
      const a = n.path[i]!, b = n.path[i + 1]!;
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }
    const k = ease(n.t);
    return { x: n.from.x + (n.to.x - n.from.x) * k, y: n.from.y + (n.to.y - n.from.y) * k };
  }

  /**
   * Nouvelles positions après un pas de temps : chaque pion suit sa trajectoire minute par minute (mouvement continu),
   * sur `animMs` millisecondes.
   */
  setTrajectories(views: ReadonlyMap<string, UnitView>, trails: ReadonlyMap<string, Vec2[]>, animMs = 1800): void {
    this.views = views;
    for (const id of this.visible) {
      const n = this.nodes.get(id);
      const v = views.get(id);
      if (!n || !v || n.leaving) continue;
      const tr = trails.get(id);
      const cur = this.at(n);
      if (tr && tr.length > 1) { n.path = [cur, ...tr.slice(1)]; n.from = cur; n.to = tr[tr.length - 1]!; }
      else { n.path = null; n.from = cur; n.to = v.pos; }
      n.t = 0;
      n.dur = animMs;
    }
    this.dirtyCut = true;
  }

  /** Flèches de marche : cap (degrés) des unités en mouvement, null sinon. */
  setMarching(headings: ReadonlyMap<string, number>): void {
    for (const [id, n] of this.nodes) {
      const h = headings.get(id);
      n.march.visible = h !== undefined;
      if (h === undefined) continue;
      const g = n.march;
      g.clear();
      const r = (h * Math.PI) / 180;
      const ux = Math.sin(r), uy = -Math.cos(r); // écran : y vers le bas
      // Petit chevron plein au bord du pion, dans le sens de la marche.
      const R = Math.max(n.w, n.h) / 2 + 5;
      const cx = ux * Math.min(R, n.w / 2 / Math.max(0.2, Math.abs(ux)) + 4);
      const cy = uy * Math.min(R, n.h / 2 / Math.max(0.2, Math.abs(uy)) + 4);
      const px = -uy, py = ux;
      g.poly([cx + ux * 6, cy + uy * 6, cx + px * 4.5, cy + py * 4.5, cx - px * 4.5, cy - py * 4.5], true)
        .fill({ color: 0x1d4f91 }).stroke({ color: 0xffffff, width: 1.2 });
    }
  }

  /** État sur les pions (points de force, pastilles). */
  setStatus(status: ReadonlyMap<string, CounterStatus>): void {
    this.status = status;
    for (const n of this.nodes.values()) this.drawStatus(n);
  }

  private drawStatus(n: Node): void {
    const st = this.status.get(n.id);
    const g = n.statusG;
    g.clear();
    for (const t of n.badgeTexts) t.visible = false;
    if (!st) return;
    // Points de force en bas à gauche, dans le cadre.
    const pw = n.w >= 40 ? 4 : 3.4;
    const gap = n.w >= 40 ? 1.8 : 1.3;
    const x0 = -n.w / 2 + 3.5;
    const y0 = n.h / 2 - 3.2 - 3;
    for (let k = 0; k < 5; k++) g.rect(x0 + k * (pw + gap), y0, pw, 3);
    g.stroke({ color: COUNTER_INK, width: 0.8 });
    for (let k = 0; k < 5; k++) g.rect(x0 + k * (pw + gap), y0, pw, 3);
    g.fill({ color: 0xffffff });
    for (let k = 0; k < st.pips; k++) g.rect(x0 + k * (pw + gap), y0, pw, 3);
    if (st.pips > 0) g.fill({ color: COUNTER_INK });
    // Pastilles en haut à droite, sur le cadre.
    st.badges.slice(0, 2).forEach((b, k) => {
      const cx = n.w / 2 - k * (2 * BADGE.radiusPx + 2);
      const cy = -n.h / 2;
      const col = ALERT_BADGES.has(b) ? BADGE.alert : BADGE.normal;
      g.circle(cx, cy, BADGE.radiusPx).fill({ color: 0xffffff }).stroke({ color: col, width: 1.3 });
      const t = n.badgeTexts[k]!;
      t.text = b;
      t.tint = col;
      t.position.set(cx, cy);
      t.visible = true;
    });
  }

  setLockedLevel(level: number | null): void {
    if (level === this.lockedLevel) return;
    this.lockedLevel = level;
    this.dirtyCut = true;
  }

  setSelection(ids: ReadonlySet<string>): void {
    this.selected = ids;
    for (const [id, n] of this.nodes) {
      n.outline.visible = ids.has(id);
      n.root.zIndex = this.zIndex(id);
    }
  }

  get visibleIds(): ReadonlySet<string> {
    return this.visible;
  }

  private zIndex(id: string): number {
    return (this.views.get(id)?.def.level ?? 0) * 10 + (this.selected.has(id) ? 5 : 0);
  }

  private texture(def: UnitDef, w: number, h: number, dashed: boolean): Texture {
    const key = `${def.side}|${def.branch}|${w}x${h}|${dashed ? 1 : 0}`;
    let t = this.textures.get(key);
    if (!t) {
      const g = new Graphics();
      drawCounter(g, def.branch, SIDE_FILL[def.side], { w, h, border: COUNTER.border, ink: COUNTER_INK, shadow: COUNTER.shadow }, dashed);
      t = this.renderer.generateTexture({ target: g, resolution: 3, antialias: true });
      g.destroy();
      this.textures.set(key, t);
    }
    return t;
  }

  private node(id: string): Node {
    let n = this.nodes.get(id);
    if (n) return n;
    const v = this.views.get(id)!;
    const d = v.def;
    const { w, h } = COUNTER_SIZE[Math.min(4, d.level)] ?? COUNTER_SIZE[4]!;
    const root = new Container();
    const tex = this.texture(d, w, h, true); // toutes les positions sont provisoires (C) à ce stade
    const box = new Sprite(tex);
    box.anchor.set(w / 2 / tex.width, h / 2 / tex.height);
    const fs = d.level <= 1 ? 13 : d.level === 2 ? 12.5 : d.level === 3 ? 11.5 : 11;
    const size = new BitmapText({ text: d.sizeSymbol, style: { fontFamily: FONT_NAME, fontSize: fs - 1, letterSpacing: 0.5 } });
    size.anchor.set(0.5, 1);
    size.position.set(0, -h / 2 + 1);
    const name = new BitmapText({ text: d.shortName, style: { fontFamily: FONT_NAME, fontSize: fs + 1 } });
    name.anchor.set(0.5, 0);
    name.position.set(0, h / 2 + 1);
    const outline = new Graphics().roundRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 3).stroke({ color: SELECTION_COLOR, width: 3 });
    outline.visible = this.selected.has(id);
    root.addChild(outline, box, size, name);
    let motherWidth = 0;
    const m = motherFormation(d, this.defsById);
    if (m) {
      const mother = new BitmapText({ text: m, style: { fontFamily: FONT_NAME, fontSize: 9 } });
      mother.anchor.set(0.5, 0);
      mother.rotation = -Math.PI / 2;
      mother.position.set(w / 2 + 2, 0);
      mother.tint = 0x444444;
      root.addChild(mother);
      motherWidth = mother.height;
    }
    const statusG = new Graphics();
    const badgeTexts = [0, 1].map(() => {
      const t = new BitmapText({ text: "", style: { fontFamily: FONT_NAME, fontSize: 10 } });
      t.anchor.set(0.5, 0.5);
      t.visible = false;
      return t;
    });
    const march = new Graphics();
    march.visible = false;
    root.addChild(statusG, ...badgeTexts, march);
    root.zIndex = this.zIndex(id);
    root.visible = false;
    this.container.addChild(root);
    n = { id, root, outline, w, h, from: v.pos, to: v.pos, t: 1, alphaFrom: 0, alphaTo: 0, leaving: false, nameWidth: name.width, motherWidth, dur: ANIM_MS, statusG, badgeTexts, path: null, march };
    this.nodes.set(id, n);
    this.drawStatus(n);
    return n;
  }

  /** Recalcule la coupe si le niveau ou les formations ouvertes ont changé ; renvoie vrai si une animation est en cours. */
  update(cam: Camera, dtMs: number): boolean {
    const locked = this.lockedLevel !== null ? LOCK_TIERS.find((t) => t.level === this.lockedLevel) : undefined;
    const tier = locked ?? tierForScale(cam.scale);
    this.tierLabel = locked ? `${tier.label} (verrouillé)` : tier.label;
    if (tier.level !== this.level || this.dirtyCut) {
      const first = this.level < 0;
      this.level = tier.level;
      this.dirtyCut = false;
      this.recut(first);
    }
    let animating = false;
    for (const n of this.nodes.values()) {
      if (n.t >= 1 || !Number.isFinite(n.dur)) continue;
      n.t = Math.min(1, n.t + dtMs / n.dur);
      animating = true;
      if (n.t >= 1 && n.leaving) n.root.visible = false;
    }
    return animating;
  }

  private recut(instant: boolean): void {
    this.cutVersion++;
    const next = new Set(visibleUnits(this.views, this.level, this.opened));
    const prev = this.visible;
    for (const id of next) {
      if (prev.has(id)) continue;
      const n = this.node(id);
      const v = this.views.get(id)!;
      const anc = nearestVisible(this.views, id, prev);
      n.path = null;
      n.from = anc ? this.views.get(anc)!.pos : v.pos;
      n.to = v.pos;
      n.alphaFrom = instant ? 1 : 0;
      n.alphaTo = 1;
      n.t = instant ? 1 : 0;
      n.dur = ANIM_MS;
      n.leaving = false;
      n.root.visible = true;
    }
    for (const id of prev) {
      if (next.has(id)) continue;
      const n = this.nodes.get(id);
      if (!n) continue;
      const v = this.views.get(id)!;
      const anc = nearestVisible(this.views, id, next);
      n.path = null;
      n.from = v.pos;
      n.to = anc ? this.views.get(anc)!.pos : v.pos;
      n.alphaFrom = 1;
      n.alphaTo = 0;
      n.t = 0;
      n.dur = ANIM_MS;
      n.leaving = true;
    }
    this.visible = next;
  }

  layout(cam: Camera): void {
    for (const n of this.nodes.values()) {
      if (!n.root.visible) continue;
      const k = ease(n.t);
      const p = this.at(n);
      const s = cam.worldToScreen(p.x, p.y);
      n.root.position.set(Math.round(s.x), Math.round(s.y));
      n.root.alpha = n.alphaFrom + (n.alphaTo - n.alphaFrom) * k;
      const inView = s.x > -120 && s.y > -60 && s.x < cam.viewW + 120 && s.y < cam.viewH + 60;
      n.root.renderable = inView;
    }
  }

  private box(n: Node): { x0: number; y0: number; x1: number; y1: number } {
    const { x, y } = n.root.position;
    const half = Math.max(n.w / 2, n.nameWidth / 2);
    return { x0: x - half - 2, y0: y - n.h / 2 - 13, x1: x + Math.max(half, n.w / 2 + 3 + n.motherWidth) + 2, y1: y + n.h / 2 + 15 };
  }

  /** Boîtes écran des pions affichés (obstacles pour les étiquettes). */
  screenBoxes(): { x0: number; y0: number; x1: number; y1: number }[] {
    return [...this.visible].map((id) => this.nodes.get(id)).filter((n): n is Node => !!n && n.root.renderable).map((n) => this.box(n));
  }

  /** Pion sous le point écran (le plus petit échelon d'abord). */
  hitTest(x: number, y: number): string | null {
    let best: { id: string; z: number } | null = null;
    for (const id of this.visible) {
      const n = this.nodes.get(id);
      if (!n || !n.root.renderable || n.root.alpha < 0.5) continue;
      const { x: cx, y: cy } = n.root.position;
      if (Math.abs(x - cx) <= n.w / 2 + 2 && Math.abs(y - cy) <= n.h / 2 + 2) {
        const z = n.root.zIndex;
        if (!best || z > best.z) best = { id, z };
      }
    }
    return best?.id ?? null;
  }

  /** Position écran d'un pion affiché (tests, panneaux). */
  screenPosition(id: string): { x: number; y: number } | null {
    const n = this.nodes.get(id);
    if (!n || !this.visible.has(id) || !n.root.renderable) return null;
    return { x: n.root.position.x, y: n.root.position.y };
  }

  /** Pions affichés dont le centre est dans le polygone écran (lasso). */
  inPolygon(poly: readonly { x: number; y: number }[]): string[] {
    const out: string[] = [];
    for (const id of this.visible) {
      const n = this.nodes.get(id);
      if (!n || !n.root.renderable) continue;
      const { x, y } = n.root.position;
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i]!;
        const b = poly[j]!;
        if ((a.y > y) !== (b.y > y) && x < a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y)) inside = !inside;
      }
      if (inside) out.push(id);
    }
    return out.sort();
  }

  get stats(): { visible: number; created: number; level: number } {
    return { visible: this.visible.size, created: this.nodes.size, level: this.level };
  }
}
