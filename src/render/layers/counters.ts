/**
 * Pions OTAN des formations (espace écran, taille constante).
 * Deux étages pour le jalon 1 : « corps » (formations racines) au dézoom, « divisions » (niveau 2) au zoom,
 * avec un fondu. Le zoom sémantique animé complet arrive au jalon 2. Affichage seulement.
 */
import { Container, Graphics, Sprite, Text, type Renderer, type Texture } from "pixi.js";
import type { UnitDef } from "../../schema";
import type { FormationView } from "../../sim/scenario/formationView";
import type { Camera } from "../camera";
import { COUNTER, COUNTER_INK, FONT, SIDE_FILL, ZOOM_TIERS } from "../palette";
import { drawCounter } from "../symbols/nato";
import type { HoverInfo } from "./labels";

type Tier = "corps" | "division";

interface CounterItem {
  view: FormationView;
  tier: Tier;
  node: Container;
  w: number;
  h: number;
  info: HoverInfo;
}

/**
 * Formation mère à afficher sur le côté du pion : la division (niveau 2) pour un élément plus petit,
 * sinon le parent direct. Sert à montrer qu'un élément détaché appartient toujours à sa formation.
 */
export function motherFormation(def: UnitDef, defsById: ReadonlyMap<string, UnitDef>): string | null {
  let p = def.originalParentId ? defsById.get(def.originalParentId) : undefined;
  if (!p) return null;
  if (def.level > 2) {
    while (p && p.level > 2 && p.originalParentId) p = defsById.get(p.originalParentId);
  }
  return p ? p.shortName : null;
}

const CONF_FR: Record<string, string> = { A: "A (archives)", B: "B (synthèse)", C: "C (estimation)", design: "paramètre de jeu" };

export class CounterLayer {
  readonly container = new Container();
  private readonly items: CounterItem[] = [];
  private readonly textures = new Map<string, Texture>();
  private tierAlpha = { corps: 1, division: 0 };
  private currentTier: Tier = "corps";

  constructor(private readonly renderer: Renderer, views: readonly FormationView[], defsById: ReadonlyMap<string, UnitDef>) {
    for (const v of views) {
      const tier: Tier | null = v.isRoot ? "corps" : v.def.level === 2 ? "division" : null;
      if (!tier) continue;
      const big = tier === "corps";
      const { w, h } = big ? COUNTER.big : COUNTER.small;
      const node = new Container();
      const dashed = v.posProv.confidence === "C";
      const tex = this.texture(v.def, w, h, dashed);
      const box = new Sprite(tex);
      // Centre du cadre (l'image déborde à droite et en bas : ombre, hampe).
      box.anchor.set(w / 2 / tex.width, h / 2 / tex.height);
      const halo = { color: 0xffffff, width: 3, join: "round" as const };
      // Taille au-dessus.
      const size = new Text({
        text: v.def.sizeSymbol,
        style: { fontFamily: FONT, fontSize: big ? 12 : 11, fontWeight: "700", fill: COUNTER_INK, stroke: { ...halo, width: 2.5 }, letterSpacing: 0.6 },
      });
      size.anchor.set(0.5, 1);
      size.position.set(0, -h / 2 + 0.5);
      // Nom en dessous.
      const label = new Text({
        text: v.def.shortName,
        style: { fontFamily: FONT, fontSize: big ? 13.5 : 12.5, fontWeight: "700", fill: COUNTER_INK, stroke: halo },
      });
      label.anchor.set(0.5, 0);
      label.position.set(0, h / 2 + 1);
      node.addChild(box, size, label);
      // Formation mère, à la verticale sur le côté droit (référence : carte de Bergen, « 69. ID »).
      const parentName = motherFormation(v.def, defsById);
      if (parentName) {
        const mother = new Text({
          text: parentName,
          style: { fontFamily: FONT, fontSize: 9.5, fontWeight: "700", fill: 0x333333, stroke: { ...halo, width: 2.5 } },
        });
        mother.anchor.set(0.5, 0);
        mother.rotation = -Math.PI / 2;
        mother.position.set(w / 2 + 2, 0);
        node.addChild(mother);
      }
      this.container.addChild(node);
      const chain = v.path.slice(0, -1).map((id) => defsById.get(id)?.name).filter((n): n is string => Boolean(n));
      const cmd = v.def.commander ? `${v.def.commander.rank} ${v.def.commander.name}` : null;
      this.items.push({
        view: v, tier, node, w, h,
        info: {
          title: `${v.def.shortName} — ${v.def.name}`,
          lines: [
            chain.length ? `Subordination : ${chain.join(" › ")}` : "",
            cmd ? `Commandant : ${cmd}` : "",
            `Position : ${CONF_FR[v.posProv.confidence] ?? v.posProv.confidence}${v.posProv.confidence === "C" ? " — provisoire" : ""}`,
            v.posProv.note ?? "",
          ].filter(Boolean),
        },
      });
    }
  }

  private texture(def: UnitDef, w: number, h: number, dashed: boolean): Texture {
    const key = `${def.side}|${def.branch}|${w}x${h}|${dashed ? 1 : 0}`;
    let t = this.textures.get(key);
    if (!t) {
      const g = new Graphics();
      drawCounter(g, def.branch, SIDE_FILL[def.side], { w, h, border: COUNTER.border, ink: COUNTER_INK, shadow: COUNTER.shadow }, dashed);
      t = this.renderer.generateTexture({ target: g, resolution: 3, antialias: true });
      g.destroy();
      this.textures.set(key, t);
    }
    return t;
  }

  /** Avance le fondu entre étages ; renvoie vrai tant qu'une animation est en cours. */
  update(cam: Camera, dtMs: number): boolean {
    this.currentTier = cam.scale < ZOOM_TIERS.corpsBelow ? "corps" : "division";
    const k = 1 - Math.exp(-dtMs / 90);
    let animating = false;
    for (const t of ["corps", "division"] as const) {
      const target = t === this.currentTier ? 1 : 0;
      const a = this.tierAlpha[t] + (target - this.tierAlpha[t]) * k;
      this.tierAlpha[t] = Math.abs(a - target) < 0.01 ? target : a;
      if (this.tierAlpha[t] !== target) animating = true;
    }
    return animating;
  }

  layout(cam: Camera): void {
    for (const it of this.items) {
      const s = cam.worldToScreen(it.view.pos.x, it.view.pos.y);
      it.node.position.set(Math.round(s.x), Math.round(s.y));
      const a = this.tierAlpha[it.tier];
      it.node.alpha = a;
      it.node.visible = a > 0.01 && s.x > -150 && s.y > -60 && s.x < cam.viewW + 150 && s.y < cam.viewH + 60;
    }
  }

  /** Boîtes écran des pions visibles de l'étage courant (obstacles pour les étiquettes). */
  screenBoxes(): { x0: number; y0: number; x1: number; y1: number }[] {
    const out: { x0: number; y0: number; x1: number; y1: number }[] = [];
    for (const it of this.items) {
      if (it.tier !== this.currentTier || !it.node.visible) continue;
      const x = it.node.x;
      const y = it.node.y;
      const label = it.node.children[2] as Text;
      const mother = it.node.children[3] as Text | undefined;
      const half = Math.max(it.w / 2, label.width / 2);
      out.push({
        x0: x - half - 2, y0: y - it.h / 2 - 14,
        x1: x + Math.max(half, it.w / 2 + 4 + (mother ? mother.height : 0)) + 2, y1: y + it.h / 2 + label.height + 3,
      });
    }
    return out;
  }

  hitTest(x: number, y: number): HoverInfo | null {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]!;
      if (!it.node.visible || this.tierAlpha[it.tier] < 0.5) continue;
      const b = it.node.getBounds();
      if (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) return it.info;
    }
    return null;
  }

  get tier(): Tier {
    return this.currentTier;
  }

  get stats(): { corps: number; division: number } {
    return { corps: this.items.filter((i) => i.tier === "corps").length, division: this.items.filter((i) => i.tier === "division").length };
  }
}
