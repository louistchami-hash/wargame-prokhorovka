/**
 * Vue de la carte : application Pixi, conteneur « monde » (en mètres, y inversé) et surcouche écran.
 * Ne contient que de l'affichage ; l'état d'interface (sélection, formations ouvertes) lui est transmis.
 */
import { Application, Container, Graphics } from "pixi.js";
import type { ScenarioData } from "../client/scenarioData";
import { Camera } from "./camera";
import type { UnitState, Vec2 } from "../schema";
import { CounterLayer, installCounterFont } from "./layers/counters";
import { EnvelopeLayer } from "./layers/envelopes";
import { LabelLayer, type HoverInfo } from "./layers/labels";
import { buildReliefSprite } from "./layers/relief";
import { TerrainVectorLayer } from "./layers/terrainVector";
import { SELECTION_COLOR } from "./palette";

export type MapHit = { kind: "unit"; id: string } | { kind: "place"; info: HoverInfo };

export interface MapStats { fps: number; scale: number; tier: string; labels: { total: number; visible: number }; counters: { visible: number; created: number; level: number }; lineRebuilds: number; renders: number }

export class MapView {
  readonly camera: Camera;
  private readonly world = new Container();
  private readonly overlay = new Container();
  private readonly vector: TerrainVectorLayer;
  private readonly labels: LabelLayer;
  readonly counters: CounterLayer;
  readonly envelopes: EnvelopeLayer;
  private readonly lasso = new Graphics();
  private states: Readonly<Record<string, UnitState>>;
  private stateVersion = 0;
  private lastVersion = -1;
  private lineRebuilds = 0;
  private needsRender = true;
  private needsLabels = true;
  private renders = 0;
  private wasAnimating = false;
  /** Écouteurs appelés quand la vue change (échelle graphique, info-bulle…). */
  readonly onViewChange: ((cam: Camera) => void)[] = [];
  /** Hook appelé à chaque image (contrôles clavier continus). */
  onFrame: ((dtMs: number) => void) | null = null;

  private constructor(readonly app: Application, private readonly host: HTMLElement, data: ScenarioData) {
    this.camera = new Camera(data.terrain.bounds);
    this.world.addChild(buildReliefSprite(data.terrain, data.elevationDm));
    this.vector = new TerrainVectorLayer(data.terrain);
    this.world.addChild(this.vector.container);
    this.envelopes = new EnvelopeLayer(data.views);
    this.world.addChild(this.envelopes.container);
    this.states = data.states;
    this.labels = new LabelLayer(data.terrain);
    installCounterFont();
    this.counters = new CounterLayer(app.renderer, data.views, data.defsById);
    this.overlay.addChild(this.labels.container, this.counters.container, this.lasso);
    app.stage.addChild(this.world, this.overlay);
    this.resize();
    this.camera.fit();
    // Rendu à la demande : on ne redessine que si la vue a changé (pas de travail du processeur graphique au repos).
    app.ticker.remove(app.render, app);
    app.ticker.add((t) => this.frame(t.deltaMS));
    new ResizeObserver(() => { this.resize(); this.needsRender = true; }).observe(host);
  }

  static async create(host: HTMLElement, data: ScenarioData): Promise<MapView> {
    const app = new Application();
    await app.init({
      failIfMajorPerformanceCaveat: false,
      resizeTo: host,
      background: "#eef0e4",
      // Anticrénelage matériel (MSAA) : désactivable par ?aa=0 (rendu logiciel, machines modestes).
      antialias: new URLSearchParams(location.search).get("aa") !== "0",
      autoDensity: true,
      resolution: window.devicePixelRatio || 1,
    });
    host.appendChild(app.canvas);
    app.canvas.setAttribute("aria-label", "Carte de la bataille de Prokhorovka");
    return new MapView(app, host, data);
  }

  private resize(): void {
    this.camera.setViewport(this.host.clientWidth, this.host.clientHeight);
  }

  requestRender(): void {
    this.needsRender = true;
  }

  setSelection(ids: ReadonlySet<string>): void {
    this.counters.setSelection(ids);
    this.needsRender = true;
  }

  setOpened(ids: ReadonlySet<string>): void {
    this.counters.setOpened(ids);
    this.needsRender = true;
  }

  /** Échelon affiché verrouillé (null : il suit le zoom). */
  setLockedLevel(level: number | null): void {
    this.counters.setLockedLevel(level);
    this.needsRender = true;
  }

  /** Nouvel état des éléments (bac à sable) : positions, fronts. */
  setStates(states: Readonly<Record<string, UnitState>>): void {
    this.states = states;
    this.stateVersion++;
    this.needsRender = true;
  }

  /** Le point écran est-il dans la zone d'opération de la formation ? */
  formationContains(id: string, sx: number, sy: number): boolean {
    const p: Vec2 = this.camera.screenToWorld(sx, sy);
    return this.envelopes.contains(id, p, this.states, this.camera.scale, this.stateVersion);
  }

  /** Tracé du lasso (coordonnées écran) ; null pour l'effacer. */
  drawLasso(points: readonly { x: number; y: number }[] | null): void {
    this.lasso.clear();
    if (points && points.length > 1) {
      this.lasso.poly(points.flatMap((p) => [p.x, p.y]), true).fill({ color: SELECTION_COLOR, alpha: 0.12 }).stroke({ color: SELECTION_COLOR, width: 2, alpha: 0.9 });
    }
    this.needsRender = true;
  }

  private frame(dtMs: number): void {
    this.onFrame?.(dtMs);
    this.camera.update(dtMs);
    const animating = this.counters.update(this.camera, dtMs);
    const changed = this.camera.version !== this.lastVersion;
    if (changed) {
      this.lastVersion = this.camera.version;
      this.camera.applyTo(this.world);
      // Lignes à épaisseur écran constante : redessinées quand l'échelle a changé d'un facteur > 1,4.
      if (this.vector.ensureScale(this.camera.scale)) this.lineRebuilds++;
      for (const f of this.onViewChange) f(this.camera);
    }
    if (this.envelopes.update(this.counters.visibleIds, this.states, this.camera.scale, this.stateVersion)) this.needsRender = true;
    const fadeEnded = this.wasAnimating && !animating;
    this.wasAnimating = animating;
    if (changed || animating || fadeEnded || this.needsRender) this.counters.layout(this.camera);
    // Les étiquettes évitent les pions affichés.
    if (changed || fadeEnded || this.needsLabels) {
      this.needsLabels = false;
      this.labels.layout(this.camera, this.counters.screenBoxes());
    }
    if (animating) this.needsLabels = true;
    if (changed || animating || fadeEnded || this.needsRender) {
      this.needsRender = false;
      this.app.render();
      this.renders++;
    }
  }

  hitTest(x: number, y: number): MapHit | null {
    const id = this.counters.hitTest(x, y);
    if (id) return { kind: "unit", id };
    const info = this.labels.hitTest(x, y);
    return info ? { kind: "place", info } : null;
  }

  stats(): MapStats {
    return {
      fps: Math.round(this.app.ticker.FPS), scale: this.camera.scale, tier: this.counters.tierLabel,
      labels: this.labels.count, counters: this.counters.stats, lineRebuilds: this.lineRebuilds, renders: this.renders,
    };
  }
}
