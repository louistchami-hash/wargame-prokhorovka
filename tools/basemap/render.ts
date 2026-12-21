/**
 * Fond de carte pré-rendu en tuiles (jalon 3.5) : tools/basemap/renderer.js dessiné dans Chromium (Playwright), une fois.
 * Niveaux : 8, 4, 2 et 1 m par pixel (tuiles de 1024 px au niveau 0, de 2048 px ensuite), en WebP. Sortie : public/basemap/ (servi par Vite, copié dans
 * l'aperçu), avec index.json. Usage : npm run basemap (après python3 tools/basemap/clean.py).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { decodeElevation } from "../../src/sim/core/elevation";

const ROOT = join(import.meta.dirname, "..", "..");
const SCN = join(ROOT, "data/scenarios/prokhorovka-1943/baked");
const OUT = join(ROOT, "public/basemap");
/** Résolution (m/px) et taille des tuiles (px) de chaque niveau ; le niveau 1 m/px supprime le flou aux zooms rapprochés. */
export const LEVELS = [{ res: 8, tile: 1024 }, { res: 4, tile: 2048 }, { res: 2, tile: 2048 }, { res: 1, tile: 2048 }];

const terrain = JSON.parse(readFileSync(join(SCN, "terrain.json"), "utf8"));
const elevFile = JSON.parse(readFileSync(join(SCN, "elevation.json"), "utf8"));
const dm = decodeElevation(elevFile);
const geo = JSON.parse(readFileSync(join(import.meta.dirname, "build", "basemap-geo.json"), "utf8"));
const e = terrain.elevation;
const b = terrain.bounds;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<!doctype html><html><body></body></html>");
await page.addScriptTag({ content: readFileSync(join(import.meta.dirname, "renderer.js"), "utf8") });
await page.evaluate(([g, el]) => (window as unknown as { initBasemap: (a: unknown, b: unknown) => void }).initBasemap(g, el), [geo, {
  cols: e.cols, rows: e.rows, cell: e.cellSize_m, min_m: e.min_m, max_m: e.max_m, minX: b.minX, maxY: b.maxY, dm: Array.from(dm),
}] as const);
const index: { bounds: typeof b; tile: number; levels: { res: number; tile: number; cols: number; rows: number }[] } = { bounds: b, tile: LEVELS[0]!.tile, levels: [] };
const only = process.argv[2] !== undefined ? Number(process.argv[2]) : null; // un seul niveau (essais)
const t0 = Date.now();
for (const [li, { res, tile: TILE }] of LEVELS.entries()) {
  const span = TILE * res;
  const cols = Math.ceil((b.maxX - b.minX) / span);
  const rows = Math.ceil((b.maxY - b.minY) / span);
  index.levels.push({ res, tile: TILE, cols, rows });
  if (only !== null && only !== li) continue;
  mkdirSync(join(OUT, `L${li}`), { recursive: true });
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const minX = b.minX + tx * span;
      const maxY = b.maxY - ty * span;
      const url = await page.evaluate(([a, bb, c, d, w, h, l]) => (window as unknown as { renderTile: (...x: number[]) => string }).renderTile(a, bb, c, d, w, h, l), [minX, maxY - span, minX + span, maxY, TILE, TILE, li] as const);
      writeFileSync(join(OUT, `L${li}`, `${tx}_${ty}.webp`), Buffer.from(url.split(",")[1]!, "base64"));
    }
  }
  console.log(`niveau ${li} (${res} m/px) : ${cols} × ${rows} tuiles, ${Math.round((Date.now() - t0) / 1000)} s`);
}
writeFileSync(join(OUT, "index.json"), JSON.stringify(index));
await browser.close();
