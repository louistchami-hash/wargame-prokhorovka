/**
 * Champs d'influence sur une grille (C §6 et §12 révisés, maquettes validées le 2026-12-16) :
 * - barrières naturelles : la Psel et les ravins arrêtent l'influence (distance géodésique, pas à vol d'oiseau) ;
 * - noyau d'un élément : poids × exp(−d²/2σ²), d géodésique ;
 * - zones des formations : partage de l'espace dans chaque camp (chaque point à la plus influente), contour par marching
 *   squares lissé (Chaikin) : deux voisines ont exactement la même frontière ;
 * - territoire à trois états (contrôlé, disputé, neutre), provisoire jusqu'à la carte d'influence du jalon 5.
 * Pur et déterministe (dexp, ordres d'itération fixes).
 */
import type { TerrainData, Vec2 } from "../../schema";
import { dexp } from "../core/dmath";
import { rasterizePolygon, traverseSegment } from "./costGrid";

export interface Grid { cell: number; cols: number; rows: number; minX: number; minY: number }

export function makeGrid(bounds: TerrainData["bounds"], cell: number): Grid {
  return { cell, cols: Math.ceil((bounds.maxX - bounds.minX) / cell), rows: Math.ceil((bounds.maxY - bounds.minY) / cell), minX: bounds.minX, minY: bounds.minY };
}

export const cellIndex = (g: Grid, p: Vec2): number => {
  const c = Math.min(g.cols - 1, Math.max(0, Math.floor((p.x - g.minX) / g.cell)));
  const r = Math.min(g.rows - 1, Math.max(0, Math.floor((p.y - g.minY) / g.cell)));
  return r * g.cols + c;
};
export const cellPos = (g: Grid, i: number): Vec2 => {
  const c = i % g.cols;
  return { x: g.minX + (c + 0.5) * g.cell, y: g.minY + ((i - c) / g.cols + 0.5) * g.cell };
};

/** Cellules qui arrêtent l'influence : rivière (ligne, valeur 2) et ravins (zones, valeur 1). */
export function barrierMask(g: Grid, terrain: Pick<TerrainData, "features">): Uint8Array {
  const bar = new Uint8Array(g.cols * g.rows);
  for (const f of terrain.features) {
    if (f.kind === "area" && f.type === "balka") rasterizePolygon(g, f.geometry, (k) => { bar[k] = 1; });
  }
  for (const f of terrain.features) {
    if (f.kind === "line" && f.type === "river") for (let i = 1; i < f.geometry.length; i++) traverseSegment(g, f.geometry[i - 1]!, f.geometry[i]!, (k) => { bar[k] = 2; });
  }
  return bar;
}

/** Tas binaire minimal (distance, indice), égalités par indice. */
class MinHeap {
  private d: number[] = [];
  private i: number[] = [];
  get size(): number { return this.i.length; }
  push(d: number, i: number): void {
    let k = this.i.length;
    this.d.push(d); this.i.push(i);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (this.d[p]! < d || (this.d[p] === d && this.i[p]! < i)) break;
      this.d[k] = this.d[p]!; this.i[k] = this.i[p]!; k = p;
    }
    this.d[k] = d; this.i[k] = i;
  }
  pop(): [number, number] {
    const td = this.d[0]!;
    const ti = this.i[0]!;
    const ld = this.d.pop()!;
    const li = this.i.pop()!;
    const n = this.i.length;
    if (n > 0) {
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        if (l >= n) break;
        let c = l;
        if (l + 1 < n && (this.d[l + 1]! < this.d[l]! || (this.d[l + 1] === this.d[l] && this.i[l + 1]! < this.i[l]!))) c = l + 1;
        if (this.d[c]! > ld || (this.d[c] === ld && this.i[c]! > li)) break;
        this.d[k] = this.d[c]!; this.i[k] = this.i[c]!; k = c;
      }
      this.d[k] = ld; this.i[k] = li;
    }
    return [td, ti];
  }
}

const SQRT2 = 1.4142135623730951;

const scratch = new WeakMap<Grid, { dist: Float64Array; seen: Uint8Array }>();

/** Distances géodésiques (8 voisins, sans traverser les barrières) depuis p, jusqu'à R mètres. Indices triés. */
export function geodesic(g: Grid, bar: Uint8Array, p: Vec2, R: number): { idx: Int32Array; dist: Float64Array } {
  const n = g.cols * g.rows;
  let sc = scratch.get(g);
  if (!sc) { sc = { dist: new Float64Array(n).fill(Infinity), seen: new Uint8Array(n) }; scratch.set(g, sc); }
  const D = sc.dist;
  const touched: number[] = [];
  const src = cellIndex(g, p);
  D[src] = 0;
  touched.push(src);
  const heap = new MinHeap();
  heap.push(0, src);
  while (heap.size) {
    const [d, i] = heap.pop();
    if (d > D[i]!) continue;
    const c = i % g.cols;
    const r = (i - c) / g.cols;
    for (let dr = -1; dr <= 1; dr++) {
      const rr = r + dr;
      if (rr < 0 || rr >= g.rows) continue;
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const cc = c + dc;
        if (cc < 0 || cc >= g.cols) continue;
        const j = rr * g.cols + cc;
        // On n'entre pas dans une barrière depuis l'extérieur (une unité dans un ravin en sort, mais on ne le traverse pas).
        if (bar[j] && !bar[i]) continue;
        const nd = d + (dr && dc ? g.cell * SQRT2 : g.cell);
        if (nd > R || nd >= D[j]!) continue;
        if (D[j] === Infinity) touched.push(j);
        D[j] = nd;
        heap.push(nd, j);
      }
    }
  }
  touched.sort((a2, b2) => a2 - b2);
  const idx = Int32Array.from(touched);
  const dist = new Float64Array(idx.length);
  for (let k = 0; k < idx.length; k++) { dist[k] = D[idx[k]!]!; D[idx[k]!] = Infinity; }
  return { idx, dist };
}

/** Ajoute au champ le noyau gaussien géodésique d'un élément. */
export function addKernel(g: Grid, bar: Uint8Array, field: Float32Array, p: Vec2, weight: number, sigma: number): void {
  const { idx, dist } = geodesic(g, bar, p, 3 * sigma);
  const k = 1 / (2 * sigma * sigma);
  for (let n = 0; n < idx.length; n++) field[idx[n]!] = field[idx[n]!]! + weight * dexp(-dist[n]! * dist[n]! * k);
}

/** Contours (anneaux) de la ligne de niveau 0 d'un champ scalaire (marching squares), lissés par Chaikin. */
export function contours(g: Grid, s: Float32Array, smooth = 2): Vec2[][] {
  const P = (c: number, r: number): Vec2 => ({ x: g.minX + (c + 0.5) * g.cell, y: g.minY + (r + 0.5) * g.cell });
  const lerp = (a: Vec2, b: Vec2, va: number, vb: number): Vec2 => {
    const t = va / (va - vb);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };
  const segs: [Vec2, Vec2][] = [];
  for (let r = 0; r < g.rows - 1; r++) {
    for (let c = 0; c < g.cols - 1; c++) {
      const v = [s[r * g.cols + c]!, s[r * g.cols + c + 1]!, s[(r + 1) * g.cols + c + 1]!, s[(r + 1) * g.cols + c]!];
      if (v.every((x) => x > 0) || v.every((x) => x <= 0)) continue;
      const p = [P(c, r), P(c + 1, r), P(c + 1, r + 1), P(c, r + 1)];
      const e: Vec2[] = [];
      for (let k = 0; k < 4; k++) {
        const a = v[k]!;
        const b = v[(k + 1) % 4]!;
        if ((a > 0) !== (b > 0)) e.push(lerp(p[k]!, p[(k + 1) % 4]!, a, b));
      }
      if (e.length === 2) segs.push([e[0]!, e[1]!]);
      else if (e.length === 4) { segs.push([e[0]!, e[1]!]); segs.push([e[2]!, e[3]!]); }
    }
  }
  const key = (p: Vec2): string => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;
  const adj = new Map<string, Vec2[]>();
  for (const [a, b] of segs) {
    (adj.get(key(a)) ?? adj.set(key(a), []).get(key(a))!).push(b);
    (adj.get(key(b)) ?? adj.set(key(b), []).get(key(b))!).push(a);
  }
  const used = new Set<string>();
  const ek = (a: Vec2, b: Vec2): string => `${key(a)}|${key(b)}`;
  const rings: Vec2[][] = [];
  for (const [a0, b0] of segs) {
    if (used.has(ek(a0, b0))) continue;
    used.add(ek(a0, b0)); used.add(ek(b0, a0));
    const ring = [a0, b0];
    for (let guard = 0; guard < 100000; guard++) {
      const last = ring[ring.length - 1]!;
      const next = (adj.get(key(last)) ?? []).find((x) => !used.has(ek(last, x)));
      if (!next) break;
      used.add(ek(last, next)); used.add(ek(next, last));
      if (key(next) === key(ring[0]!)) break;
      ring.push(next);
    }
    if (ring.length >= 4) {
      let out = ring;
      for (let k = 0; k < smooth; k++) out = chaikin(out);
      rings.push(out);
    }
  }
  return rings;
}

export function chaikin(r: readonly Vec2[]): Vec2[] {
  const o: Vec2[] = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[i]!;
    const b = r[(i + 1) % r.length]!;
    o.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y }, { x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
  }
  return o;
}

export interface ZoneField {
  id: string;
  side: string;
  /** > 0 dans la zone ; valeur = marge d'influence (sert au fondu vers les bords). */
  s: Float32Array;
  rings: Vec2[][];
}

/**
 * Partage de l'espace entre unités d'un même camp : zone de u = { I_u > max(I_v, v voisin du même camp), I_u > seuil }.
 * `fields` : champ de chaque unité (même grille) ; `only` : ne calculer que les zones de ces unités (survol).
 */
export function partitionZones(g: Grid, units: readonly { id: string; side: string; field: Float32Array }[], threshold: number, only?: ReadonlySet<string>): ZoneField[] {
  const n = g.cols * g.rows;
  const bySide = new Map<string, typeof units[number][]>();
  for (const u of units) bySide.set(u.side, [...(bySide.get(u.side) ?? []), u]);
  const out: ZoneField[] = [];
  for (const [, list] of [...bySide.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    // Meilleur et second meilleur champ par cellule (une seule passe par unité).
    const best = new Float32Array(n);
    const second = new Float32Array(n);
    const owner = new Int32Array(n).fill(-1);
    list.forEach((u, k) => {
      const f = u.field;
      for (let i = 0; i < n; i++) {
        const v = f[i]!;
        if (v > best[i]!) { second[i] = best[i]!; best[i] = v; owner[i] = k; } else if (v > second[i]!) second[i] = v;
      }
    });
    list.forEach((u, k) => {
      if (only && !only.has(u.id)) return;
      const s = new Float32Array(n);
      const f = u.field;
      for (let i = 0; i < n; i++) {
        const other = owner[i] === k ? second[i]! : best[i]!;
        s[i] = Math.min(f[i]! - other, f[i]! - threshold);
      }
      out.push({ id: u.id, side: u.side, s, rings: contours(g, s) });
    });
  }
  return out;
}

/** Territoire provisoire : 1 = DE, 2 = SU, 3 = disputé, 0 = neutre. */
export function territory(de: Float32Array, su: Float32Array, threshold: number, dominance: number): Uint8Array {
  const out = new Uint8Array(de.length);
  for (let i = 0; i < de.length; i++) {
    const a = de[i]!;
    const b = su[i]!;
    if (a < threshold && b < threshold) continue;
    out[i] = a > dominance * b ? 1 : b > dominance * a ? 2 : 3;
  }
  return out;
}

/**
 * Profondeur de chaque case tenue : distance (m) à la case la plus proche tenue par l'autre camp ou disputée (distance de
 * chanfrein, 8 voisins). Sert à teinter le territoire plus fort près du contact et presque pas loin derrière.
 * Cases neutres et disputées : 0. Aucun contact sur la carte : Infinity.
 */
export function territoryDepth(t: Uint8Array, cols: number, rows: number, cell: number): Float32Array {
  const out = new Float32Array(t.length);
  const D = cell * 1.4142135623730951;
  for (const side of [1, 2] as const) {
    const d = new Float32Array(t.length).fill(Infinity);
    // Sources : cases de l'autre camp ou disputées.
    for (let i = 0; i < t.length; i++) if (t[i] === 3 || (t[i] !== 0 && t[i] !== side)) d[i] = 0;
    const relax = (i: number, j: number, w: number): void => { const v = d[j]! + w; if (v < d[i]!) d[i] = v; };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c > 0) relax(i, i - 1, cell);
      if (r > 0) { relax(i, i - cols, cell); if (c > 0) relax(i, i - cols - 1, D); if (c < cols - 1) relax(i, i - cols + 1, D); }
    }
    for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c;
      if (c < cols - 1) relax(i, i + 1, cell);
      if (r < rows - 1) { relax(i, i + cols, cell); if (c < cols - 1) relax(i, i + cols + 1, D); if (c > 0) relax(i, i + cols - 1, D); }
    }
    for (let i = 0; i < t.length; i++) if (t[i] === side) out[i] = d[i]!;
  }
  return out;
}

/** Poids d'influence d'un élément (design) : effectif et blindés. */
export function influenceWeight(s: { personnel: { present: number }; equipment: Readonly<Record<string, { operational: number }>> }, armored: (equipmentId: string) => boolean): number {
  let w = s.personnel.present / 400;
  for (const e of Object.keys(s.equipment).sort()) if (armored(e)) w += s.equipment[e]!.operational * 0.12;
  return Math.max(0.3, w);
}

/** Noyaux géodésiques mis en cache par élément, position et largeur (recalculés seulement pour les éléments qui bougent). */
export class KernelCache {
  private m = new Map<string, { idx: Int32Array; vals: Float32Array }>();
  constructor(private readonly g: Grid, private readonly bar: Uint8Array) {}
  kernel(id: string, p: Vec2, sigma: number): { idx: Int32Array; vals: Float32Array } {
    const key = `${id}|${p.x}|${p.y}|${sigma}`;
    let k = this.m.get(key);
    if (!k) {
      const { idx, dist } = geodesic(this.g, this.bar, p, 3 * sigma);
      const vals = new Float32Array(idx.length);
      const q = 1 / (2 * sigma * sigma);
      for (let n = 0; n < idx.length; n++) vals[n] = dexp(-dist[n]! * dist[n]! * q);
      k = { idx, vals };
      if (this.m.size > 4000) this.m.clear();
      this.m.set(key, k);
    }
    return k;
  }
  /** Champ d'un ensemble d'éléments (poids × noyau). */
  field(items: readonly { id: string; pos: Vec2; w: number }[], sigma: number): Float32Array {
    const f = new Float32Array(this.g.cols * this.g.rows);
    for (const it of items) {
      const k = this.kernel(it.id, it.pos, sigma);
      for (let n = 0; n < k.idx.length; n++) f[k.idx[n]!] = f[k.idx[n]!]! + it.w * k.vals[n]!;
    }
    return f;
  }
}
