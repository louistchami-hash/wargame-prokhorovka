/**
 * Territoire à trois états (C §12 révisé) : teinte douce du camp qui contrôle, hachures fines et peu contrastées là où
 * c'est disputé, rien en terrain neutre. La teinte est la plus forte au contact des deux camps et s'efface vers l'arrière
 * (jalon 4 : elle ne voile plus le fond de carte). Pas de ligne de front tracée. Texture à la résolution de la grille, agrandie avec
 * lissage (bords doux) ; hachures en motif à espacement constant à l'écran, masquées par la zone disputée.
 */
import { Container, Graphics, Sprite, Texture, TilingSprite } from "pixi.js";
import { contours, territoryDepth, type Grid } from "../../sim/systems/fields";
import { TERRITORY } from "../palette";

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

export class TerritoryLayer {
  readonly container = new Container();
  private readonly tint: Sprite;
  private readonly mask = new Graphics();
  private readonly hatch: TilingSprite;
  private readonly tintCanvas: HTMLCanvasElement;
  private key = "";

  constructor(private readonly g: Grid) {
    this.tintCanvas = canvas(g.cols, g.rows);
    this.tint = new Sprite(Texture.from(this.tintCanvas));
    const tile = canvas(12, 12);
    const t = tile.getContext("2d")!;
    const hex = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;
    t.lineWidth = TERRITORY.hatch.widthPx * 2;
    // Motif de 12 px : diagonales x + y = 12 (allemande) et x + y = 6 ou 18 (soviétique), raccordées d'un motif à l'autre.
    const line = (x0: number, y0: number, x1: number, y1: number, col: number): void => { t.strokeStyle = hex(col); t.beginPath(); t.moveTo(x0, y0); t.lineTo(x1, y1); t.stroke(); };
    line(0, 12, 12, 0, TERRITORY.hatch.DE);
    line(0, 6, 6, 0, TERRITORY.hatch.SU);
    line(6, 12, 12, 6, TERRITORY.hatch.SU);
    this.hatch = new TilingSprite({ texture: Texture.from(tile), width: 10, height: 10 });
    this.hatch.alpha = TERRITORY.hatch.alpha;
    this.tint.position.set(g.minX, -(g.minY + g.rows * g.cell));
    this.tint.width = g.cols * g.cell;
    this.tint.height = g.rows * g.cell;
    this.hatch.position.set(g.minX, -(g.minY + g.rows * g.cell));
    this.hatch.width = g.cols * g.cell;
    this.hatch.height = g.rows * g.cell;
    this.hatch.mask = this.mask;
    this.container.addChild(this.tint, this.mask, this.hatch);
  }

  /** Redessine si l'état a changé ; ajuste l'espacement des hachures à l'échelle (pixels écran constants). */
  update(stateVersion: number, scale: number, compute: () => Uint8Array): void {
    // Motif de 12 px de texture pour 2 × espacement px écran.
    const k = (2 * TERRITORY.hatch.spacingPx) / 12 / scale;
    this.hatch.tileScale.set(k, k);
    const key = `${stateVersion}`;
    if (key === this.key) return;
    this.key = key;
    const t = compute();
    const { cols, rows } = this.g;
    const tc = this.tintCanvas.getContext("2d")!;
    const ti = tc.createImageData(cols, rows);
    const contested = new Float32Array(cols * rows).fill(-1);
    const depth = territoryDepth(t, cols, rows, this.g.cell);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = t[r * cols + c]!;
        if (!v) continue;
        const o = ((rows - 1 - r) * cols + c) * 4; // rangée 0 de la grille au sud
        if (v === 3) { contested[r * cols + c] = 1; continue; }
        const col = v === 1 ? TERRITORY.DE : TERRITORY.SU;
        // Opacité : pleine au contact, puis décroissance douce jusqu'à un fond presque transparent.
        const d = depth[r * cols + c]!;
        const f = TERRITORY.depth.floor + (1 - TERRITORY.depth.floor) * Math.exp(-(((Number.isFinite(d) ? d : 1e9) / TERRITORY.depth.fade_m) ** 2));
        ti.data[o] = col[0]; ti.data[o + 1] = col[1]; ti.data[o + 2] = col[2]; ti.data[o + 3] = Math.round(col[3] * f);
      }
    }
    tc.putImageData(ti, 0, 0);
    this.tint.texture.source.update();
    // Zone disputée : contours lissés, remplis dans le masque des hachures.
    this.mask.clear();
    const rings = contours(this.g, contested, 2);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const ring of rings) {
      this.mask.poly(ring.flatMap((p) => [p.x, -p.y]), true);
      for (const p of ring) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    }
    this.mask.fill({ color: 0xffffff });
    // Le motif ne couvre que l'emprise de la zone disputée (moins de pixels à remplir).
    this.hatch.visible = rings.length > 0;
    if (rings.length) {
      this.hatch.position.set(x0, -y1);
      this.hatch.width = x1 - x0;
      this.hatch.height = y1 - y0;
    }
  }
}
