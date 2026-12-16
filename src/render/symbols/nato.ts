/**
 * Symboles OTAN (APP-6 simplifié) : une seule description, deux sorties (Pixi pour la carte, SVG pour la légende).
 * Coordonnées dans un cadre unitaire : x ∈ [0,1] de gauche à droite, y ∈ [0,1] de haut en bas.
 */
import type { Graphics } from "pixi.js";
import type { Branch } from "../../schema";

export type Prim =
  | { k: "line"; x1: number; y1: number; x2: number; y2: number }
  | { k: "ellipse"; cx: number; cy: number; rx: number; ry: number }
  | { k: "track"; x: number; y: number; w: number; h: number }
  | { k: "dot"; cx: number; cy: number; r: number }
  | { k: "arc"; cx: number; cy: number; r: number; from: number; to: number }
  /** Hampe de QG : trait vertical sous le coin inférieur gauche, hors du cadre. */
  | { k: "staff"; len: number };

const X: Prim[] = [{ k: "line", x1: 0, y1: 0, x2: 1, y2: 1 }, { k: "line", x1: 0, y1: 1, x2: 1, y2: 0 }];
const ARMOR: Prim = { k: "ellipse", cx: 0.5, cy: 0.5, rx: 0.3, ry: 0.26 };
const TRACK: Prim = { k: "track", x: 0.22, y: 0.7, w: 0.56, h: 0.17 };
const DOT: Prim = { k: "dot", cx: 0.5, cy: 0.45, r: 0.1 };
const CHEVRON: Prim[] = [{ k: "line", x1: 0, y1: 1, x2: 0.5, y2: 0 }, { k: "line", x1: 0.5, y1: 0, x2: 1, y2: 1 }];

/** Types d'unités affichés dans la légende (ordre de la légende) et leur arme représentative. */
export const LEGEND_TYPES: { label: string; branch: Branch }[] = [
  { label: "Infanterie", branch: "infantry" },
  { label: "Blindé", branch: "tank" },
  { label: "Mécanisé / motorisé", branch: "mechanized" },
  { label: "Parachutiste", branch: "airborne" },
  { label: "Reconnaissance", branch: "recon" },
  { label: "Artillerie", branch: "artillery" },
  { label: "Artillerie automotrice", branch: "spArtillery" },
  { label: "Antichar", branch: "antitank" },
  { label: "Canon d'assaut", branch: "assaultGun" },
  { label: "Génie", branch: "engineer" },
  { label: "QG", branch: "hq" },
];

/** Symbole de l'arme. */
export function branchSymbol(branch: Branch): Prim[] {
  switch (branch) {
    case "panzer": case "tank": case "heavyTank": return [ARMOR];
    case "panzergrenadier": case "mechanized": case "motorRifle": return [...X, ARMOR];
    // Parachutiste : arc en forme de voilure sous le croisement.
    case "airborne": return [...X, { k: "arc", cx: 0.5, cy: 0.56, r: 0.2, from: 0.15 * Math.PI, to: 0.85 * Math.PI }];
    case "artillery": case "rocketArtillery": return [{ k: "dot", cx: 0.5, cy: 0.5, r: 0.11 }];
    case "spArtillery": return [DOT, TRACK];
    case "antitank": return CHEVRON;
    case "assaultGun": return [...CHEVRON, TRACK];
    case "recon": case "motorcycle": return [{ k: "line", x1: 0, y1: 1, x2: 1, y2: 0 }];
    case "engineer": return [
      { k: "line", x1: 0.2, y1: 0.3, x2: 0.8, y2: 0.3 },
      { k: "line", x1: 0.2, y1: 0.3, x2: 0.2, y2: 0.7 },
      { k: "line", x1: 0.5, y1: 0.3, x2: 0.5, y2: 0.7 },
      { k: "line", x1: 0.8, y1: 0.3, x2: 0.8, y2: 0.7 },
    ];
    case "antiair": return [{ k: "arc", cx: 0.5, cy: 1, r: 0.32, from: Math.PI, to: 2 * Math.PI }];
    case "signals": return [{ k: "line", x1: 0, y1: 0, x2: 0.5, y2: 0.62 }, { k: "line", x1: 0.5, y1: 0.62, x2: 0.5, y2: 0.38 }, { k: "line", x1: 0.5, y1: 0.38, x2: 1, y2: 1 }];
    case "hq": return [{ k: "staff", len: 0.7 }];
    case "rifle": case "infantry": default: return X;
  }
}

export interface CounterGeom { w: number; h: number; border: number; ink: number; shadow?: { dx: number; dy: number; alpha: number } }

/**
 * Dessine un pion dans un Graphics Pixi. Origine en haut à gauche du cadre ; rien n'est dessiné en coordonnées
 * négatives (l'ombre et la hampe débordent vers la droite et le bas), ce qui permet de centrer l'image sur le cadre.
 */
export function drawCounter(g: Graphics, branch: Branch, fill: number, geom: CounterGeom, dashed = false): void {
  const { w, h, border, ink, shadow } = geom;
  if (shadow) {
    // Ombre douce : trois rectangles de plus en plus larges et transparents.
    for (let i = 2; i >= 0; i--) {
      g.roundRect(shadow.dx - i * 0.8 + 0.8, shadow.dy - i * 0.8 + 0.8, w + i * 1.6 - 1.6, h + i * 1.6 - 1.6, 1 + i).fill({ color: 0x000000, alpha: shadow.alpha / (i + 1.5) });
    }
  }
  g.rect(0, 0, w, h).fill({ color: fill });
  const sw = Math.max(1.2, border * 0.62);
  const prims = branchSymbol(branch);
  for (const p of prims) {
    switch (p.k) {
      case "line": g.moveTo(p.x1 * w, p.y1 * h).lineTo(p.x2 * w, p.y2 * h).stroke({ width: sw, color: ink, cap: "butt" }); break;
      case "ellipse": g.ellipse(p.cx * w, p.cy * h, p.rx * w, p.ry * h).stroke({ width: sw, color: ink }); break;
      case "track": g.roundRect(p.x * w, p.y * h, p.w * w, p.h * h, (p.h * h) / 2).stroke({ width: sw, color: ink }); break;
      case "dot": g.circle(p.cx * w, p.cy * h, p.r * Math.min(w, h) * 1.4).fill({ color: ink }); break;
      case "arc": {
        const r = p.r * w;
        g.moveTo(p.cx * w + r * Math.cos(p.from), p.cy * h + r * Math.sin(p.from)).arc(p.cx * w, p.cy * h, r, p.from, p.to).stroke({ width: sw, color: ink });
        break;
      }
      case "staff": g.moveTo(border / 2, h).lineTo(border / 2, h + p.len * h).stroke({ width: border, color: ink, cap: "butt" }); break;
    }
  }
  const b2 = border / 2;
  if (dashed) {
    // Bordure en tirets : position provisoire.
    const seg = 5;
    const gap = 3.5;
    const edges: [number, number, number, number][] = [[b2, b2, w - b2, b2], [w - b2, b2, w - b2, h - b2], [w - b2, h - b2, b2, h - b2], [b2, h - b2, b2, b2]];
    for (const [x1, y1, x2, y2] of edges) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      for (let d = 0; d < len; d += seg + gap) {
        const e = Math.min(d + seg, len);
        g.moveTo(x1 + ((x2 - x1) * d) / len, y1 + ((y2 - y1) * d) / len).lineTo(x1 + ((x2 - x1) * e) / len, y1 + ((y2 - y1) * e) / len);
      }
    }
    g.stroke({ width: border, color: ink, cap: "square" });
  } else {
    g.rect(b2, b2, w - border, h - border).stroke({ width: border, color: ink });
  }
}

const hex = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;

/** Le même pion en SVG (légende, panneaux). */
export function counterSvg(branch: Branch, fill: number, geom: CounterGeom, dashed = false): string {
  const { w, h, border, ink, shadow } = geom;
  const sw = Math.max(1.2, border * 0.62);
  const prims = branchSymbol(branch);
  const staff = prims.find((p): p is Extract<Prim, { k: "staff" }> => p.k === "staff");
  const W = w + (shadow ? shadow.dx + 1 : 0);
  const H = h + (shadow ? shadow.dy + 1 : 0) + (staff ? staff.len * h : 0);
  const parts: string[] = [];
  if (shadow) parts.push(`<rect x="${shadow.dx}" y="${shadow.dy}" width="${w}" height="${h}" rx="1.5" fill="#000" fill-opacity="${shadow.alpha}"/>`);
  parts.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="${hex(fill)}"/>`);
  const s = `stroke="${hex(ink)}" stroke-width="${sw}" fill="none"`;
  for (const p of prims) {
    switch (p.k) {
      case "line": parts.push(`<line x1="${p.x1 * w}" y1="${p.y1 * h}" x2="${p.x2 * w}" y2="${p.y2 * h}" ${s}/>`); break;
      case "ellipse": parts.push(`<ellipse cx="${p.cx * w}" cy="${p.cy * h}" rx="${p.rx * w}" ry="${p.ry * h}" ${s}/>`); break;
      case "track": parts.push(`<rect x="${p.x * w}" y="${p.y * h}" width="${p.w * w}" height="${p.h * h}" rx="${(p.h * h) / 2}" ${s}/>`); break;
      case "dot": parts.push(`<circle cx="${p.cx * w}" cy="${p.cy * h}" r="${p.r * Math.min(w, h) * 1.4}" fill="${hex(ink)}"/>`); break;
      case "arc": {
        const r = p.r * w;
        const x1 = p.cx * w + r * Math.cos(p.from);
        const y1 = p.cy * h + r * Math.sin(p.from);
        const x2 = p.cx * w + r * Math.cos(p.to);
        const y2 = p.cy * h + r * Math.sin(p.to);
        parts.push(`<path d="M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}" ${s}/>`);
        break;
      }
      case "staff": parts.push(`<line x1="${border / 2}" y1="${h}" x2="${border / 2}" y2="${h + p.len * h}" stroke="${hex(ink)}" stroke-width="${border}"/>`); break;
    }
  }
  parts.push(`<rect x="${border / 2}" y="${border / 2}" width="${w - border}" height="${h - border}" fill="none" stroke="${hex(ink)}" stroke-width="${border}"${dashed ? ' stroke-dasharray="4 3"' : ""}/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`;
}
