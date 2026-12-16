/**
 * Liens au QG (partie C §5.3) : fil fin de chaque pion affiché vers le QG dont il dépend. Le lien se dégrade avec la distance
 * au-delà du rayon de commandement : couleur, puis pointillés, puis clignotement. Dessin dans le repère de rendu donné par
 * `pos` ; `k` = taille d'un pixel écran dans ce repère.
 */
import { Graphics } from "pixi.js";
import type { UnitDef, UnitState } from "../../schema";
import { nearestVisible, type UnitView } from "../../sim/scenario/unitViews";
import { commandingHQ, hqIndex } from "../../sim/systems/command";
import { LINK } from "../palette";

type Pt = { x: number; y: number };

function dashed(g: Graphics, a: Pt, b: Pt, dash: number, gap: number): void {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < dash * 0.1) return;
  const ux = (b.x - a.x) / L;
  const uy = (b.y - a.y) / L;
  for (let d = 0; d < L; d += dash + gap) {
    const e = Math.min(L, d + dash);
    g.moveTo(a.x + ux * d, a.y + uy * d).lineTo(a.x + ux * e, a.y + uy * e);
  }
}

export class LinkLayer {
  readonly g = new Graphics();
  private readonly hqOf: Map<string, string>;
  /** Vrai si un lien rompu clignote (la carte doit alors se redessiner régulièrement). */
  blinking = false;

  constructor(private readonly defsById: ReadonlyMap<string, UnitDef>) {
    this.hqOf = hqIndex(defsById.values());
  }

  draw(
    visible: ReadonlySet<string>, views: ReadonlyMap<string, UnitView>, states: Readonly<Record<string, UnitState>>,
    pos: (id: string) => Pt | null, blinkOn: boolean, k = 1, displayed: ReadonlySet<string> = visible,
  ): void {
    const g = this.g;
    g.clear();
    this.blinking = false;
    const buckets: { good: [Pt, Pt][]; goodSU: [Pt, Pt][]; warn: [Pt, Pt][]; bad: [Pt, Pt][]; broken: [Pt, Pt][] } = { good: [], goodSU: [], warn: [], bad: [], broken: [] };
    for (const id of [...visible].sort()) {
      const v = views.get(id);
      if (!v) continue;
      const source = v.isLeaf ? id : this.hqOf.get(id);
      if (!source || !states[source]) continue;
      const c = commandingHQ(source, this.defsById, this.hqOf, states);
      if (!c) continue;
      const target = displayed.has(c.hq) ? c.hq : nearestVisible(views, c.hq, displayed);
      if (!target || target === id || v.ancestors.includes(target)) continue;
      const a = pos(id);
      const b = pos(target);
      if (!a || !b) continue;
      const q = states[source]!.command.linkQuality;
      const seg: [Pt, Pt] = [a, b];
      if (q >= 0.999) (v.def.side === "SU" ? buckets.goodSU : buckets.good).push(seg);
      else if (q >= 0.5) buckets.warn.push(seg);
      else if (q >= 0.2) buckets.bad.push(seg);
      else buckets.broken.push(seg);
    }
    for (const [a, b] of buckets.good) g.moveTo(a.x, a.y).lineTo(b.x, b.y);
    g.stroke({ color: LINK.good, width: LINK.px * k, alpha: 0.3 });
    for (const [a, b] of buckets.goodSU) g.moveTo(a.x, a.y).lineTo(b.x, b.y);
    g.stroke({ color: LINK.goodSU, width: LINK.px * k, alpha: 0.3 });
    for (const [a, b] of buckets.warn) g.moveTo(a.x, a.y).lineTo(b.x, b.y);
    g.stroke({ color: LINK.warn, width: (LINK.px + 0.4) * k, alpha: 0.85 });
    for (const [a, b] of buckets.bad) dashed(g, a, b, 7 * k, 5 * k);
    g.stroke({ color: LINK.bad, width: (LINK.px + 0.4) * k, alpha: 0.9 });
    if (buckets.broken.length) {
      this.blinking = true;
      for (const [a, b] of buckets.broken) dashed(g, a, b, 4 * k, 5 * k);
      g.stroke({ color: LINK.bad, width: (LINK.px + 0.6) * k, alpha: blinkOn ? 0.95 : 0.15 });
    }
  }
}
