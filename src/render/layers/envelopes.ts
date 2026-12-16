/**
 * Zones d'opération (partie C §5.3) : pour chaque formation affichée, une bulle translucide de la couleur du camp qui englobe
 * tous ses éléments ; pour les formations ouvertes (division, régiment), un contour discret. Dessin en mètres dans le
 * conteneur « monde », redessiné quand la coupe, les positions ou nettement l'échelle changent.
 * La géométrie vient de sim/systems/envelope.ts.
 */
import { Container, Graphics } from "pixi.js";
import type { UnitState, Vec2 } from "../../schema";
import type { UnitView } from "../../sim/scenario/unitViews";
import { envelopeContains, formationEnvelope, type Envelope } from "../../sim/systems/envelope";
import { ENVELOPE, ENVELOPE_STYLE } from "../palette";
import { dashes, flat } from "./terrainVector";

export class EnvelopeLayer {
  readonly container = new Container();
  private readonly fills = new Graphics();
  private readonly edges = new Graphics();
  private builtScale = 0;
  private key = "";
  private cache = new Map<string, Envelope>();
  private cacheKey = "";

  constructor(private views: ReadonlyMap<string, UnitView>) {
    this.container.addChild(this.fills, this.edges);
  }

  setViews(views: ReadonlyMap<string, UnitView>): void {
    this.views = views;
    this.key = "";
    this.cache.clear();
  }

  private bufferFor(scale: number): number {
    return Math.max(ENVELOPE.bufferMin_m, ENVELOPE.bufferPx / scale);
  }

  /** Enveloppe d'une formation à l'échelle donnée (mise en cache tant que l'échelle et l'état ne changent pas). */
  envelope(id: string, states: Readonly<Record<string, UnitState>>, scale: number, stateVersion: number): Envelope | null {
    const v = this.views.get(id);
    if (!v || v.isLeaf) return null;
    const ck = `${stateVersion}|${this.bucket(scale)}`;
    if (ck !== this.cacheKey) { this.cache.clear(); this.cacheKey = ck; }
    let e = this.cache.get(id);
    if (!e) {
      e = formationEnvelope(v, states, { buffer_m: this.bufferFor(this.bucket(scale)) });
      this.cache.set(id, e);
    }
    return e;
  }

  /** Échelle arrondie par paliers de 1,25 : évite de recalculer à chaque image d'un zoom. */
  private bucket(scale: number): number {
    return 1.25 ** Math.round(Math.log(scale) / Math.log(1.25));
  }

  contains(id: string, p: Vec2, states: Readonly<Record<string, UnitState>>, scale: number, stateVersion: number): boolean {
    const e = this.envelope(id, states, scale, stateVersion);
    return !!e && envelopeContains(e, p);
  }

  /**
   * Redessine si nécessaire. `visible` : pions affichés. Renvoie vrai si le dessin a changé.
   */
  update(visible: ReadonlySet<string>, states: Readonly<Record<string, UnitState>>, scale: number, stateVersion: number): boolean {
    const b = this.bucket(scale);
    const ids = [...visible].sort();
    const key = `${stateVersion}|${b}|${ids.join(",")}`;
    if (key === this.key) return false;
    this.key = key;
    this.builtScale = b;
    const px = 1 / b;
    const main: string[] = [];
    const context = new Set<string>();
    for (const id of ids) {
      const v = this.views.get(id);
      if (!v) continue;
      if (!v.isLeaf) main.push(id);
      // Contexte : la formation parente ouverte (division au niveau des régiments, régiment au niveau des bataillons).
      const parent = v.ancestors[v.ancestors.length - 1];
      if (parent && this.views.get(parent)!.def.level >= 2 && !visible.has(parent)) context.add(parent);
    }
    const f = this.fills;
    const g = this.edges;
    f.clear();
    g.clear();
    // Contextes d'abord (dessous), du plus grand au plus petit échelon.
    const ctx = [...context].sort((a, b2) => this.views.get(a)!.def.level - this.views.get(b2)!.def.level || (a < b2 ? -1 : 1));
    for (const id of ctx) {
      const e = this.envelope(id, states, scale, stateVersion);
      if (!e) continue;
      const st = ENVELOPE_STYLE[this.views.get(id)!.def.side];
      const level = this.views.get(id)!.def.level;
      f.poly(flat(e.ring)).fill({ color: st.fill, alpha: ENVELOPE.contextFillAlpha });
      const ring = [...e.ring, e.ring[0]!];
      const w = (level <= 2 ? ENVELOPE.contextEdgePx + 0.4 : ENVELOPE.contextEdgePx) * px;
      for (const [p, q] of dashes(ring, 9 * px, 5 * px)) g.moveTo(p.x, -p.y).lineTo(q.x, -q.y);
      g.stroke({ color: st.edge, width: w, alpha: ENVELOPE.contextEdgeAlpha });
    }
    for (const id of main) {
      const e = this.envelope(id, states, scale, stateVersion);
      if (!e) continue;
      const st = ENVELOPE_STYLE[this.views.get(id)!.def.side];
      f.poly(flat(e.ring)).fill({ color: st.fill, alpha: ENVELOPE.fillAlpha });
      g.poly(flat(e.ring)).stroke({ color: st.edge, width: ENVELOPE.edgePx * px, alpha: ENVELOPE.edgeAlpha, join: "round" });
      for (const o of e.outliers) {
        for (const [p, q] of dashes([o.pos, o.anchor], 4 * px, 3 * px)) g.moveTo(p.x, -p.y).lineTo(q.x, -q.y);
        g.stroke({ color: st.edge, width: 1.2 * px, alpha: 0.8 });
      }
    }
    return true;
  }

  get scale(): number {
    return this.builtScale;
  }
}
