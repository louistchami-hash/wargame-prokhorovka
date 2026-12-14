/**
 * Pions OTAN des formations (espace écran, taille constante).
 * Deux étages pour le jalon 1 : « corps » (formations racines) au dézoom, « divisions » (niveau 2) au zoom,
 * avec un fondu. Le zoom sémantique animé complet arrive au jalon 2. Affichage seulement.
 */
import { Container, Graphics, Sprite, Text, type Renderer, type Texture } from "pixi.js";
import type { UnitDef } from "../../schema";
import type { FormationView } from "../../sim/scenario/formationView";
import type { Camera } from "../camera";
import { COUNTER_INK, FONT, SIDE_FILL, ZOOM_TIERS } from "../palette";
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
      const w = big ? 40 : 34;
      const h = big ? 26 : 22;
      const node = new Container();
      const dashed = v.posProv.confidence === "C";
      const box = new Sprite(this.texture(v.def, w, h, dashed));
      box.anchor.set(0.5);
      const size = new Text({
        text: v.def.sizeSymbol,
        style: { fontFamily: FONT, fontSize: big ? 11 : 10, fontWeight: "700", fill: COUNTER_INK, stroke: { color: 0xffffff, width: 2.5, join: "round" }, letterSpacing: 0.5 },
      });
      size.anchor.set(0.5, 1);
      size.position.set(0, -h / 2 + 1);
      const label = new Text({
        text: v.def.shortName,
        style: { fontFamily: FONT, fontSize: big ? 12.5 : 11.5, fontWeight: "700", fill: COUNTER_INK, stroke: { color: 0xffffff, width: 3, join: "round" } },
      });
      label.anchor.set(0, 0.5);
      label.position.set(w / 2 + 4, 0);
      node.addChild(box, size, label);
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
      drawCounter(g, def.branch, SIDE_FILL[def.side], { w, h, border: 1.6, ink: COUNTER_INK }, dashed);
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
      out.push({ x0: x - it.w / 2 - 2, y0: y - it.h / 2 - 13, x1: x + it.w / 2 + 4 + label.width + 2, y1: y + it.h / 2 + 2 });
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
