/**
 * Fond de carte : teinte hypsométrique légère × ombrage (méthode de Horn), calculés depuis le raster d'altitude cuit.
 * Rendu uniquement : aucune règle de jeu ici.
 */
import { Sprite, Texture } from "pixi.js";
import type { TerrainData } from "../../schema";
import { RELIEF } from "../palette";

export function buildReliefSprite(terrain: TerrainData, elevationDm: Int16Array): Sprite {
  const { cols, rows, cellSize_m: cell, min_m, max_m } = terrain.elevation;
  const z = (c: number, r: number): number => {
    const cc = c < 0 ? 0 : c >= cols ? cols - 1 : c;
    const rr = r < 0 ? 0 : r >= rows ? rows - 1 : r;
    return elevationDm[rr * cols + cc]! / 10;
  };
  // Azimut géographique → angle mathématique (convention ESRI : 360 − az + 90).
  const az = (((360 - RELIEF.azimuthDeg + 90) % 360) * Math.PI) / 180;
  const alt = (RELIEF.altitudeDeg * Math.PI) / 180;
  const zenith = Math.PI / 2 - alt;
  const ex = RELIEF.exaggeration;
  const canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(cols, rows);
  const range = Math.max(1, max_m - min_m);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Horn : gradients à partir du voisinage 3×3 (rangée 0 au nord).
      const a = z(c - 1, r - 1), b = z(c, r - 1), cc = z(c + 1, r - 1);
      const d = z(c - 1, r), f = z(c + 1, r);
      const g = z(c - 1, r + 1), h = z(c, r + 1), i = z(c + 1, r + 1);
      const dzdx = ((cc + 2 * f + i) - (a + 2 * d + g)) / (8 * cell);
      const dzdy = ((g + 2 * h + i) - (a + 2 * b + cc)) / (8 * cell); // vers le sud
      const slope = Math.atan(ex * Math.hypot(dzdx, dzdy));
      const aspect = Math.atan2(dzdy, -dzdx);
      let shade = Math.cos(zenith) * Math.cos(slope) + Math.sin(zenith) * Math.sin(slope) * Math.cos(az - aspect);
      shade = RELIEF.shadeMin + (RELIEF.shadeMax - RELIEF.shadeMin) * Math.max(0, Math.min(1, (shade - 0.35) / 0.65));
      const t = Math.max(0, Math.min(1, (z(c, r) - min_m) / range));
      const o = (r * cols + c) * 4;
      for (let k = 0; k < 3; k++) {
        const base = RELIEF.low[k]! + (RELIEF.high[k]! - RELIEF.low[k]!) * t;
        img.data[o + k] = Math.max(0, Math.min(255, Math.round(base * shade)));
      }
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = Texture.from(canvas);
  tex.source.scaleMode = "linear";
  const sprite = new Sprite(tex);
  // Coordonnées de rendu (x, −y) : coin nord-ouest de l'emprise.
  sprite.position.set(terrain.bounds.minX, -terrain.bounds.maxY);
  sprite.width = cols * cell;
  sprite.height = rows * cell;
  return sprite;
}
