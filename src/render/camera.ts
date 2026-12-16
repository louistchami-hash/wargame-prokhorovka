/**
 * Caméra 2D : centre en mètres (x est, y nord), échelle en pixels par mètre.
 * Coordonnées de rendu Pixi : (x, −y) en mètres ; le conteneur « monde » porte l'échelle et la translation.
 * Zoom et déplacement animés par interpolation exponentielle vers une cible.
 */
import type { Container } from "pixi.js";

export interface Extent { minX: number; minY: number; maxX: number; maxY: number }
export interface ScreenPoint { x: number; y: number }

export class Camera {
  cx = 0;
  cy = 0;
  scale = 0.05;
  private tcx = 0;
  private tcy = 0;
  private tscale = 0.05;
  viewW = 1;
  viewH = 1;
  minScale = 0.02;
  maxScale = 2.5;
  /** Point focal d'un zoom animé : le point monde (wx, wy) reste sous le point écran (sx, sy). */
  private focus: { sx: number; sy: number; wx: number; wy: number } | null = null;
  /** Incrémenté à chaque changement effectif : les couches redessinent seulement si besoin. */
  version = 0;

  constructor(private readonly extent: Extent) {}

  setViewport(w: number, h: number): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    const ex = this.extent;
    // Dézoom maximal : toute l'emprise visible avec une marge.
    this.minScale = Math.min(this.viewW / ((ex.maxX - ex.minX) * 1.08), this.viewH / ((ex.maxY - ex.minY) * 1.08));
    this.tscale = this.clampScale(this.tscale);
    this.scale = this.clampScale(this.scale);
    this.clampCenter();
    this.version++;
  }

  /** Cadre toute l'emprise (ou un rectangle donné). */
  fit(e: Extent = this.extent, animate = false): void {
    this.tcx = (e.minX + e.maxX) / 2;
    this.tcy = (e.minY + e.maxY) / 2;
    this.tscale = this.clampScale(Math.min(this.viewW / ((e.maxX - e.minX) * 1.08), this.viewH / ((e.maxY - e.minY) * 1.08)));
    if (!animate) this.snap();
    this.clampCenter();
  }

  private clampScale(s: number): number {
    return Math.min(this.maxScale, Math.max(this.minScale, s));
  }

  /** Garde le centre dans l'emprise (avec une demi-vue de marge). */
  private clampCenter(): void {
    const ex = this.extent;
    const hw = this.viewW / 2 / this.tscale;
    const hh = this.viewH / 2 / this.tscale;
    const midX = (ex.minX + ex.maxX) / 2;
    const midY = (ex.minY + ex.maxY) / 2;
    const clamp = (v: number, lo: number, hi: number, mid: number): number => (lo > hi ? mid : Math.min(hi, Math.max(lo, v)));
    const m = 0.15;
    this.tcx = clamp(this.tcx, ex.minX + hw - (ex.maxX - ex.minX) * m, ex.maxX - hw + (ex.maxX - ex.minX) * m, midX);
    this.tcy = clamp(this.tcy, ex.minY + hh - (ex.maxY - ex.minY) * m, ex.maxY - hh + (ex.maxY - ex.minY) * m, midY);
  }

  private snap(): void {
    this.focus = null;
    this.cx = this.tcx;
    this.cy = this.tcy;
    this.scale = this.tscale;
    this.version++;
  }

  worldToScreen(x: number, y: number): ScreenPoint {
    return { x: (x - this.cx) * this.scale + this.viewW / 2, y: (this.cy - y) * this.scale + this.viewH / 2 };
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.viewW / 2) / this.scale + this.cx, y: this.cy - (sy - this.viewH / 2) / this.scale };
  }

  /** Zoom d'un facteur autour d'un point écran (le point sous le curseur reste fixe). */
  zoomAt(sx: number, sy: number, factor: number, animate = true): void {
    const ns = this.clampScale(this.tscale * factor);
    if (animate) {
      // Le point focal est pris dans l'état courant affiché, pour un zoom sans dérive.
      this.focus = { sx, sy, wx: (sx - this.viewW / 2) / this.scale + this.cx, wy: this.cy - (sy - this.viewH / 2) / this.scale };
    }
    // Point monde sous le curseur, pour l'état cible.
    const wx = (sx - this.viewW / 2) / this.tscale + this.tcx;
    const wy = this.tcy - (sy - this.viewH / 2) / this.tscale;
    this.tscale = ns;
    this.tcx = wx - (sx - this.viewW / 2) / ns;
    this.tcy = wy + (sy - this.viewH / 2) / ns;
    this.clampCenter();
    if (!animate) this.snap();
  }

  /** Centre la vue (animé) sur un point, en gardant l'échelle ou en zoomant au moins jusqu'à minScale. */
  centerOn(x: number, y: number, minScale = 0): void {
    this.focus = null;
    this.tcx = x;
    this.tcy = y;
    this.tscale = this.clampScale(Math.max(this.tscale, minScale));
    this.clampCenter();
  }

  /** Déplacement en pixels écran (glisser : le monde suit le pointeur). */
  panBy(dx: number, dy: number, animate = false): void {
    this.focus = null;
    this.tcx -= dx / this.tscale;
    this.tcy += dy / this.tscale;
    this.clampCenter();
    if (!animate) {
      this.cx = this.tcx;
      this.cy = this.tcy;
      this.version++;
    }
  }

  get isAnimating(): boolean {
    return Math.abs(this.scale / this.tscale - 1) > 1e-4 || Math.abs(this.cx - this.tcx) * this.scale > 0.05 || Math.abs(this.cy - this.tcy) * this.scale > 0.05;
  }

  /** Avance l'animation ; renvoie vrai si la vue a changé. */
  update(dtMs: number): boolean {
    if (!this.isAnimating) {
      if (this.cx !== this.tcx || this.cy !== this.tcy || this.scale !== this.tscale) { this.snap(); return true; }
      return false;
    }
    const k = 1 - Math.exp(-dtMs / 70); // constante de temps ~70 ms
    // Interpolation logarithmique de l'échelle, et du centre de façon à garder fixe le point focal implicite.
    const ls = Math.log(this.scale) + (Math.log(this.tscale) - Math.log(this.scale)) * k;
    this.scale = Math.exp(ls);
    const f = this.focus;
    if (f && Math.abs(this.scale / this.tscale - 1) > 1e-4) {
      this.cx = f.wx - (f.sx - this.viewW / 2) / this.scale;
      this.cy = f.wy + (f.sy - this.viewH / 2) / this.scale;
    } else {
      this.focus = null;
      this.cx += (this.tcx - this.cx) * k;
      this.cy += (this.tcy - this.cy) * k;
    }
    this.version++;
    return true;
  }

  /** Applique la transformation au conteneur « monde » (coordonnées de rendu (x, −y)). */
  applyTo(world: Container): void {
    world.scale.set(this.scale);
    world.position.set(this.viewW / 2 - this.cx * this.scale, this.viewH / 2 + this.cy * this.scale);
  }

  /** Emprise monde visible. */
  visibleExtent(): Extent {
    const a = this.screenToWorld(0, this.viewH);
    const b = this.screenToWorld(this.viewW, 0);
    return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
  }
}
