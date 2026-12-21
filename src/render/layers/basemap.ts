/**
 * Fond de carte pré-rendu (jalons 3.5 et 4) : tuiles WebP de tools/basemap/render.ts, à 8, 4, 2 et 1 m par pixel. Le niveau suit
 * l'échelle ; seules les tuiles visibles du niveau courant sont chargées (le niveau le plus grossier reste dessous, en
 * secours pendant le chargement) ; les autres sont libérées. Affichage seulement.
 */
import { Container, Sprite, Texture } from "pixi.js";
import type { Camera } from "../camera";

interface BasemapIndex { bounds: { minX: number; minY: number; maxX: number; maxY: number }; tile: number; levels: { res: number; tile?: number; cols: number; rows: number }[] }

export class BasemapLayer {
  readonly container = new Container();
  private index: BasemapIndex | null = null;
  private readonly tiles = new Map<string, { sprite: Sprite; level: number; loading: boolean }>();
  private wanted = new Set<string>();
  private readonly levelHosts: Container[] = [];
  /** Appelé quand une tuile vient d'arriver (la carte se redessine). */
  onLoad: (() => void) | null = null;

  constructor(private readonly base: string) {}

  async init(): Promise<void> {
    const r = await fetch(`${this.base}basemap/index.json`);
    if (!r.ok) throw new Error(`fond de carte introuvable (${r.status})`);
    this.index = (await r.json()) as BasemapIndex;
    for (let l = 0; l < this.index.levels.length; l++) {
      const c = new Container();
      this.levelHosts.push(c);
      this.container.addChild(c);
    }
    // Niveau grossier entier, chargé d'emblée.
    const l0 = this.index.levels[0]!;
    await Promise.all(Array.from({ length: l0.cols * l0.rows }, (_, k) => this.load(0, k % l0.cols, Math.floor(k / l0.cols))));
  }

  private key(l: number, tx: number, ty: number): string {
    return `L${l}/${tx}_${ty}`;
  }

  private async load(l: number, tx: number, ty: number): Promise<void> {
    const idx = this.index!;
    const k = this.key(l, tx, ty);
    if (this.tiles.has(k)) return;
    const span = (idx.levels[l]!.tile ?? idx.tile) * idx.levels[l]!.res;
    const sprite = new Sprite();
    sprite.position.set(idx.bounds.minX + tx * span, -(idx.bounds.maxY - ty * span));
    // Léger recouvrement : pas de joint visible entre tuiles.
    sprite.width = span * 1.002;
    sprite.height = span * 1.002;
    sprite.visible = false;
    const rec = { sprite, level: l, loading: true };
    this.tiles.set(k, rec);
    this.levelHosts[l]!.addChild(sprite);
    const img = new Image();
    img.src = `${this.base}basemap/${k}.webp`;
    try { await img.decode(); } catch { this.tiles.delete(k); sprite.destroy(); return; }
    if (!this.tiles.has(k)) return; // libérée entre-temps
    const tex = Texture.from(img);
    tex.source.scaleMode = "linear";
    sprite.texture = tex;
    sprite.width = span * 1.002;
    sprite.height = span * 1.002;
    sprite.visible = true;
    rec.loading = false;
    this.onLoad?.();
  }

  /** Choisit le niveau et charge les tuiles visibles ; libère celles qui ne servent plus. */
  update(cam: Camera): void {
    const idx = this.index;
    if (!idx) return;
    const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const screenRes = 1 / (cam.scale * dpr); // mètres par pixel physique
    let level = 0;
    for (let l = 0; l < idx.levels.length; l++) if (idx.levels[l]!.res <= screenRes * 1.6) { level = l; break; } else level = l;
    const e = cam.visibleExtent();
    const want = new Set<string>();
    for (let l = 1; l <= level; l++) {
      if (l !== level) continue;
      const span = (idx.levels[l]!.tile ?? idx.tile) * idx.levels[l]!.res;
      const { cols, rows } = idx.levels[l]!;
      // Marge d'un quart de vue (les grandes tuiles fines pèsent 16 Mo en mémoire graphique : pas d'anneau entier).
      const px = (e.maxX - e.minX) * 0.25, py = (e.maxY - e.minY) * 0.25;
      const tx0 = Math.max(0, Math.floor((e.minX - px - idx.bounds.minX) / span));
      const tx1 = Math.min(cols - 1, Math.floor((e.maxX + px - idx.bounds.minX) / span));
      const ty0 = Math.max(0, Math.floor((idx.bounds.maxY - e.maxY - py) / span));
      const ty1 = Math.min(rows - 1, Math.floor((idx.bounds.maxY - e.minY + py) / span));
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) want.add(this.key(l, tx, ty));
    }
    const sig = [...want].sort().join(",");
    if (sig === [...this.wanted].sort().join(",")) return;
    this.wanted = want;
    for (const k of want) if (!this.tiles.has(k)) {
      const [, l, tx, ty] = /^L(\d+)\/(\d+)_(\d+)$/.exec(k)!.map(Number) as [number, number, number, number];
      void this.load(l, tx, ty);
    }
    // Libère les tuiles fines qui ne sont plus voulues (le niveau 0 reste).
    for (const [k, t] of [...this.tiles]) {
      if (t.level === 0 || want.has(k)) continue;
      this.tiles.delete(k);
      t.sprite.texture?.destroy(true);
      t.sprite.destroy();
    }
  }
}
