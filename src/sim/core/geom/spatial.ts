/**
 * Index spatial à grille uniforme (hachage par cellule). Invisible, pour accélérer les requêtes
 * de voisinage. Les résultats sont toujours triés par identifiant : l'ordre ne dépend pas de l'ordre
 * d'insertion, ce qui garantit le déterminisme.
 */
import type { BBox } from "./polygon";
import { dist2, type Vec2 } from "./vec";

export class GridIndex<T extends { id: string }> {
  private readonly cells = new Map<string, T[]>();
  private readonly where = new Map<string, { item: T; key: string; pos: Vec2 }>();

  constructor(readonly cellSize: number) {
    if (!(cellSize > 0)) throw new Error("GridIndex: cellSize > 0");
  }

  private key(cx: number, cy: number): string {
    return `${cx},${cy}`;
  }

  private cellOf(p: Vec2): [number, number] {
    return [Math.floor(p.x / this.cellSize), Math.floor(p.y / this.cellSize)];
  }

  get size(): number {
    return this.where.size;
  }

  insert(item: T, pos: Vec2): void {
    this.remove(item.id);
    const [cx, cy] = this.cellOf(pos);
    const k = this.key(cx, cy);
    let cell = this.cells.get(k);
    if (!cell) { cell = []; this.cells.set(k, cell); }
    cell.push(item);
    this.where.set(item.id, { item, key: k, pos: { x: pos.x, y: pos.y } });
  }

  remove(id: string): void {
    const w = this.where.get(id);
    if (!w) return;
    const cell = this.cells.get(w.key);
    if (cell) {
      const i = cell.findIndex((it) => it.id === id);
      if (i >= 0) cell.splice(i, 1);
      if (cell.length === 0) this.cells.delete(w.key);
    }
    this.where.delete(id);
  }

  /** Éléments dont la position est dans le rectangle, triés par id. */
  queryBox(b: BBox): T[] {
    const [cx0, cy0] = this.cellOf({ x: b.minX, y: b.minY });
    const [cx1, cy1] = this.cellOf({ x: b.maxX, y: b.maxY });
    const out: T[] = [];
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const cell = this.cells.get(this.key(cx, cy));
        if (!cell) continue;
        for (const it of cell) {
          const p = this.where.get(it.id)!.pos;
          if (p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY) out.push(it);
        }
      }
    }
    return out.sort((a, c) => (a.id < c.id ? -1 : a.id > c.id ? 1 : 0));
  }

  /** Éléments à moins de r mètres du centre, triés par id. */
  queryRadius(center: Vec2, r: number): T[] {
    const r2 = r * r;
    return this.queryBox({ minX: center.x - r, minY: center.y - r, maxX: center.x + r, maxY: center.y + r })
      .filter((it) => dist2(this.where.get(it.id)!.pos, center) <= r2);
  }
}
