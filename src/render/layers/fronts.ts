/**
 * Bandes de front (partie C §6.1) : le long du front de chaque élément, du côté de l'ennemi ; épaisseur, opacité et couleur
 * selon la densité (valeur de combat effective par km). Dessin en mètres, redessiné quand l'état ou nettement l'échelle change.
 */
import { Graphics } from "pixi.js";
import type { EquipmentType, UnitDef, UnitState, Vec2 } from "../../schema";
import { headingVec } from "../../sim/core/geom";
import { frontDensity } from "../../sim/systems/front";
import { FRONT, FRONT_STYLE } from "../palette";

/** Densité → [0, 1] sur une échelle logarithmique. */
export function densityLevel(d: number): number {
  if (d <= 0) return 0;
  const t = (Math.log(d) - Math.log(FRONT.densityThin)) / (Math.log(FRONT.densitySolid) - Math.log(FRONT.densityThin));
  return Math.max(0, Math.min(1, t));
}

function mix(a: number, b: number, t: number): number {
  const ch = (c: number, s: number): number => (c >> s) & 255;
  const m = (s: number): number => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

export class FrontLayer {
  readonly g = new Graphics();
  private key = "";

  constructor(private readonly defsById: ReadonlyMap<string, UnitDef>, private readonly catalog: ReadonlyMap<string, EquipmentType>) {}

  update(states: Readonly<Record<string, UnitState>>, scale: number, stateVersion: number): boolean {
    const b = 1.25 ** Math.round(Math.log(scale) / Math.log(1.25));
    const key = `${stateVersion}|${b}`;
    if (key === this.key) return false;
    this.key = key;
    const px = 1 / b;
    const g = this.g;
    g.clear();
    for (const id of Object.keys(states).sort()) {
      const s = states[id]!;
      if (!s.front || s.front.line.length < 2) continue;
      const side = this.defsById.get(id)!.side;
      const t = densityLevel(frontDensity(s, this.catalog));
      const w = (FRONT.minPx + (FRONT.maxPx - FRONT.minPx) * t) * px;
      const f = headingVec(s.facing ?? 0);
      const off = w / 2 + 1.5 * px;
      const pts: Vec2[] = s.front.line.map((p) => ({ x: p.x + f.x * off, y: p.y + f.y * off }));
      g.moveTo(pts[0]!.x, -pts[0]!.y);
      for (const p of pts.slice(1)) g.lineTo(p.x, -p.y);
      g.stroke({ color: mix(FRONT_STYLE[side].thin, FRONT_STYLE[side].solid, t), width: w, alpha: FRONT.minAlpha + (FRONT.maxAlpha - FRONT.minAlpha) * t, cap: "butt", join: "round" });
      // Liseré côté ami, pour lire la ligne tenue même quand elle est mince.
      const a = s.front.line;
      g.moveTo(a[0]!.x, -a[0]!.y);
      for (const p of a.slice(1)) g.lineTo(p.x, -p.y);
      g.stroke({ color: FRONT_STYLE[side].solid, width: 1.2 * px, alpha: 0.8 });
    }
    return true;
  }
}
