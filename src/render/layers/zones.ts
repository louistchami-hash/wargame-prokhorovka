/**
 * Zones organiques (C §12 révisé) : pour le survol (une unité), la sélection ou le calque « Zones » (toutes les unités
 * affichées). Partage de l'espace sans superposition (sim/systems/fields.ts). Remplissage très léger qui s'estompe vers les
 * bords (texture lissée) et contour fin tracé à l'intérieur de la zone (décalé vers l'intérieur d'une demi-épaisseur).
 */
import { Container, Graphics, Sprite, Texture } from "pixi.js";
import type { Vec2 } from "../../schema";
import type { Grid, ZoneField } from "../../sim/systems/fields";
import { ZONE_STYLE } from "../palette";

/** Anneau décalé vers l'intérieur de d (repère monde, y vers le haut). */
export function insetRing(ring: readonly Vec2[], d: number): Vec2[] {
  let area = 0;
  for (let i = 0; i < ring.length; i++) { const a = ring[i]!; const b = ring[(i + 1) % ring.length]!; area += a.x * b.y - b.x * a.y; }
  const sgn = area >= 0 ? 1 : -1; // sens trigonométrique : l'intérieur est à gauche
  return ring.map((p, i) => {
    const a = ring[(i - 1 + ring.length) % ring.length]!;
    const b = ring[(i + 1) % ring.length]!;
    const tx = b.x - a.x, ty = b.y - a.y;
    const l = Math.hypot(tx, ty) || 1;
    return { x: p.x - (ty / l) * d * sgn, y: p.y + (tx / l) * d * sgn };
  });
}

export class ZoneLayer {
  readonly container = new Container();
  private readonly fill: Sprite;
  private readonly edges = new Graphics();
  private readonly cv: HTMLCanvasElement;
  private key = "";

  constructor(private readonly g: Grid) {
    this.cv = document.createElement("canvas");
    this.cv.width = g.cols;
    this.cv.height = g.rows;
    this.fill = new Sprite(Texture.from(this.cv));
    this.fill.position.set(g.minX, -(g.minY + g.rows * g.cell));
    this.fill.width = g.cols * g.cell;
    this.fill.height = g.rows * g.cell;
    this.container.addChild(this.fill, this.edges);
  }

  /** `zones` : zones à dessiner ; `strong` : celle mise en avant (survol). `px` : un pixel écran en mètres. */
  draw(key: string, zones: readonly ZoneField[], strong: string | null, px: number): void {
    if (key === this.key) return;
    this.key = key;
    const { cols, rows } = this.g;
    const ctx = this.cv.getContext("2d")!;
    const img = ctx.createImageData(cols, rows);
    for (const z of zones) {
      const st = ZONE_STYLE[z.side as "DE" | "SU"] ?? ZONE_STYLE.DE;
      const amax = z.id === strong ? ZONE_STYLE.strongAlpha : ZONE_STYLE.fillAlpha;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const v = z.s[r * cols + c]!;
          if (v <= 0) continue;
          const o = ((rows - 1 - r) * cols + c) * 4;
          img.data[o] = st.rgb[0]; img.data[o + 1] = st.rgb[1]; img.data[o + 2] = st.rgb[2];
          img.data[o + 3] = Math.round(Math.min(1, v / ZONE_STYLE.fadeAt) * amax);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    this.fill.texture.source.update();
    const e = this.edges;
    e.clear();
    for (const z of zones) {
      const st = ZONE_STYLE[z.side as "DE" | "SU"] ?? ZONE_STYLE.DE;
      const w = (z.id === strong ? ZONE_STYLE.strongEdgePx : ZONE_STYLE.edgePx) * px;
      for (const ring of z.rings) {
        const r2 = insetRing(ring, w / 2);
        e.poly(r2.flatMap((p) => [p.x, -p.y]), true);
      }
      e.stroke({ color: st.edge, width: w, alpha: ZONE_STYLE.edgeAlpha, join: "round" });
    }
  }

  clear(): void {
    this.draw("vide", [], null, 1);
  }
}
