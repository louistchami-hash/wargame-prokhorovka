/**
 * Symboles OTAN (APP-6 simplifié) : une seule description, deux sorties (Pixi pour la carte, SVG pour la légende).
 * Coordonnées dans un cadre unitaire : x ∈ [0,1] de gauche à droite, y ∈ [0,1] de haut en bas.
 */
import type { Graphics } from "pixi.js";
import type { Branch } from "../../schema";

export type Prim =
  | { k: "line"; x1: number; y1: number; x2: number; y2: number }
  | { k: "ellipse"; cx: number; cy: number; rx: number; ry: number }
  | { k: "dot"; cx: number; cy: number; r: number }
  | { k: "arc"; cx: number; cy: number; r: number; from: number; to: number };

const X: Prim[] = [{ k: "line", x1: 0, y1: 0, x2: 1, y2: 1 }, { k: "line", x1: 0, y1: 1, x2: 1, y2: 0 }];
const ARMOR: Prim = { k: "ellipse", cx: 0.5, cy: 0.5, rx: 0.32, ry: 0.27 };

/** Symbole de l'arme. */
export function branchSymbol(branch: Branch): Prim[] {
  switch (branch) {
    case "panzer": case "tank": case "heavyTank": return [ARMOR];
    case "panzergrenadier": case "mechanized": case "motorRifle": return [...X, ARMOR];
    case "airborne": return [...X, { k: "arc", cx: 0.5, cy: 1.02, r: 0.2, from: Math.PI, to: 2 * Math.PI }];
    case "artillery": case "rocketArtillery": case "spArtillery": return [{ k: "dot", cx: 0.5, cy: 0.5, r: 0.12 }];
    case "antitank": return [{ k: "line", x1: 0, y1: 1, x2: 0.5, y2: 0 }, { k: "line", x1: 0.5, y1: 0, x2: 1, y2: 1 }];
    case "assaultGun": return [ARMOR, { k: "dot", cx: 0.5, cy: 0.5, r: 0.07 }];
    case "recon": case "motorcycle": return [{ k: "line", x1: 0, y1: 1, x2: 1, y2: 0 }];
    case "engineer": return [{ k: "line", x1: 0.25, y1: 0.65, x2: 0.75, y2: 0.65 }, { k: "line", x1: 0.25, y1: 0.65, x2: 0.25, y2: 0.4 }, { k: "line", x1: 0.5, y1: 0.65, x2: 0.5, y2: 0.4 }, { k: "line", x1: 0.75, y1: 0.65, x2: 0.75, y2: 0.4 }, { k: "line", x1: 0.25, y1: 0.4, x2: 0.75, y2: 0.4 }];
    case "rifle": case "infantry": default: return X;
  }
}

export interface CounterGeom { w: number; h: number; border: number; ink: number }

/** Dessine le cadre et le symbole d'un pion dans un Graphics Pixi (origine en haut à gauche). */
export function drawCounter(g: Graphics, branch: Branch, fill: number, geom: CounterGeom, dashed = false): void {
  const { w, h, border, ink } = geom;
  g.rect(0, 0, w, h).fill({ color: fill });
  if (dashed) {
    // Bordure en tirets : position provisoire.
    const seg = 4;
    const gap = 3;
    const edges: [number, number, number, number][] = [[0, 0, w, 0], [w, 0, w, h], [w, h, 0, h], [0, h, 0, 0]];
    for (const [x1, y1, x2, y2] of edges) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      for (let d = 0; d < len; d += seg + gap) {
        const e = Math.min(d + seg, len);
        g.moveTo(x1 + ((x2 - x1) * d) / len, y1 + ((y2 - y1) * d) / len).lineTo(x1 + ((x2 - x1) * e) / len, y1 + ((y2 - y1) * e) / len);
      }
    }
    g.stroke({ width: border, color: ink, cap: "butt" });
  } else {
    g.rect(border / 2, border / 2, w - border, h - border).stroke({ width: border, color: ink });
  }
  const sw = Math.max(1, border * 0.8);
  for (const p of branchSymbol(branch)) {
    switch (p.k) {
      case "line": g.moveTo(p.x1 * w, p.y1 * h).lineTo(p.x2 * w, p.y2 * h).stroke({ width: sw, color: ink, cap: "butt" }); break;
      case "ellipse": g.ellipse(p.cx * w, p.cy * h, p.rx * w, p.ry * h).stroke({ width: sw, color: ink }); break;
      case "dot": g.circle(p.cx * w, p.cy * h, p.r * Math.min(w, h) * 1.4).fill({ color: ink }); break;
      case "arc": g.arc(p.cx * w, p.cy * h, p.r * w, p.from, p.to).stroke({ width: sw, color: ink }); break;
    }
  }
}

const hex = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;

/** Le même pion en SVG (légende, panneaux). */
export function counterSvg(branch: Branch, fill: number, geom: CounterGeom, dashed = false): string {
  const { w, h, border, ink } = geom;
  const sw = Math.max(1, border * 0.8);
  const parts: string[] = [
    `<rect x="${border / 2}" y="${border / 2}" width="${w - border}" height="${h - border}" fill="${hex(fill)}" stroke="${hex(ink)}" stroke-width="${border}"${dashed ? ' stroke-dasharray="4 3"' : ""}/>`,
  ];
  for (const p of branchSymbol(branch)) {
    switch (p.k) {
      case "line": parts.push(`<line x1="${p.x1 * w}" y1="${p.y1 * h}" x2="${p.x2 * w}" y2="${p.y2 * h}" stroke="${hex(ink)}" stroke-width="${sw}"/>`); break;
      case "ellipse": parts.push(`<ellipse cx="${p.cx * w}" cy="${p.cy * h}" rx="${p.rx * w}" ry="${p.ry * h}" fill="none" stroke="${hex(ink)}" stroke-width="${sw}"/>`); break;
      case "dot": parts.push(`<circle cx="${p.cx * w}" cy="${p.cy * h}" r="${p.r * Math.min(w, h) * 1.4}" fill="${hex(ink)}"/>`); break;
      case "arc": {
        const x1 = p.cx * w + p.r * w * Math.cos(p.from);
        const y1 = p.cy * h + p.r * w * Math.sin(p.from);
        const x2 = p.cx * w + p.r * w * Math.cos(p.to);
        const y2 = p.cy * h + p.r * w * Math.sin(p.to);
        parts.push(`<path d="M${x1} ${y1} A${p.r * w} ${p.r * w} 0 0 1 ${x2} ${y2}" fill="none" stroke="${hex(ink)}" stroke-width="${sw}"/>`);
        break;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="hidden">${parts.join("")}</svg>`;
}
