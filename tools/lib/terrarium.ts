/** Tuiles d'altitude AWS Terrain Tiles au format « terrarium » (Mapzen) : altitude = R·256 + G + B/256 − 32768. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";

export const TERRARIUM_URL = (z: number, x: number, y: number): string =>
  `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

export const lonToTileX = (lon: number, z: number): number => ((lon + 180) / 360) * 2 ** z;
export const latToTileY = (lat: number, z: number): number => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};

export interface TileRange { z: number; x0: number; x1: number; y0: number; y1: number }

export function tileRange(bbox: { west: number; south: number; east: number; north: number }, z: number): TileRange {
  return {
    z,
    x0: Math.floor(lonToTileX(bbox.west, z)), x1: Math.floor(lonToTileX(bbox.east, z)),
    y0: Math.floor(latToTileY(bbox.north, z)), y1: Math.floor(latToTileY(bbox.south, z)),
  };
}

export const tileFile = (dir: string, z: number, x: number, y: number): string => join(dir, `${z}_${x}_${y}.png`);

export async function downloadTiles(range: TileRange, dir: string, log = console.log): Promise<number> {
  mkdirSync(dir, { recursive: true });
  let n = 0;
  for (let x = range.x0; x <= range.x1; x++) {
    for (let y = range.y0; y <= range.y1; y++) {
      const f = tileFile(dir, range.z, x, y);
      if (existsSync(f)) continue;
      const res = await fetch(TERRARIUM_URL(range.z, x, y));
      if (!res.ok) throw new Error(`tuile ${range.z}/${x}/${y} : HTTP ${res.status}`);
      writeFileSync(f, Buffer.from(await res.arrayBuffer()));
      n++;
    }
  }
  log(`${n} tuile(s) téléchargée(s), ${(range.x1 - range.x0 + 1) * (range.y1 - range.y0 + 1)} au total dans ${dir}`);
  return n;
}

/** Échantillonneur bilinéaire sur une mosaïque de tuiles décodées. */
export class TerrariumMosaic {
  private readonly tiles = new Map<string, Float32Array>();

  constructor(private readonly range: TileRange, private readonly dir: string) {}

  private tile(x: number, y: number): Float32Array {
    const k = `${x}_${y}`;
    let t = this.tiles.get(k);
    if (!t) {
      const f = tileFile(this.dir, this.range.z, x, y);
      if (!existsSync(f)) throw new Error(`tuile manquante ${f} : lancer npm run fetch-elevation`);
      const png = PNG.sync.read(readFileSync(f));
      t = new Float32Array(256 * 256);
      for (let i = 0; i < 256 * 256; i++) {
        t[i] = png.data[i * 4]! * 256 + png.data[i * 4 + 1]! + png.data[i * 4 + 2]! / 256 - 32768;
      }
      this.tiles.set(k, t);
    }
    return t;
  }

  /** Altitude au pixel global (px, py) de la pyramide au zoom z. */
  private pixel(px: number, py: number): number {
    const tx = Math.floor(px / 256);
    const ty = Math.floor(py / 256);
    return this.tile(tx, ty)[(py - ty * 256) * 256 + (px - tx * 256)]!;
  }

  sample(lat: number, lon: number): number {
    const gx = lonToTileX(lon, this.range.z) * 256 - 0.5;
    const gy = latToTileY(lat, this.range.z) * 256 - 0.5;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const a = this.pixel(x0, y0);
    const b = this.pixel(x0 + 1, y0);
    const c = this.pixel(x0, y0 + 1);
    const d = this.pixel(x0 + 1, y0 + 1);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }
}
