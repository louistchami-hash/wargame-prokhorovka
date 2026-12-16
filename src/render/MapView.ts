/**
 * Vue de la carte : application Pixi, conteneur « monde » (en mètres, y inversé) et surcouche écran.
 * Ne contient que de l'affichage.
 */
import { Application, Container } from "pixi.js";
import type { ScenarioData } from "../client/scenarioData";
import { Camera } from "./camera";
import { CounterLayer } from "./layers/counters";
import { LabelLayer, type HoverInfo } from "./layers/labels";
import { buildReliefSprite } from "./layers/relief";
import { TerrainVectorLayer } from "./layers/terrainVector";

export interface MapStats { fps: number; scale: number; tier: string; labels: { total: number; visible: number }; counters: { corps: number; division: number }; lineRebuilds: number }

export class MapView {
  readonly camera: Camera;
  private readonly world = new Container();
  private readonly overlay = new Container();
  private readonly vector: TerrainVectorLayer;
  private readonly labels: LabelLayer;
  private readonly counters: CounterLayer;
  private lastVersion = -1;
  private lastTier = "";
  private needsRender = true;
  private renders = 0;
  private wasFading = false;
  private lineRebuilds = 0;
  /** Écouteurs appelés quand la vue change (échelle graphique…). */
  readonly onViewChange: ((cam: Camera) => void)[] = [];
  /** Hook appelé à chaque image (contrôles clavier continus). */
  onFrame: ((dtMs: number) => void) | null = null;

  private constructor(readonly app: Application, private readonly host: HTMLElement, data: ScenarioData) {
    this.camera = new Camera(data.terrain.bounds);
    this.world.addChild(buildReliefSprite(data.terrain, data.elevationDm));
    this.vector = new TerrainVectorLayer(data.terrain);
    this.world.addChild(this.vector.container);
    this.labels = new LabelLayer(data.terrain);
    this.counters = new CounterLayer(app.renderer, data.formations, data.defsById);
    this.overlay.addChild(this.labels.container, this.counters.container);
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
      // WebGL indisponible : message clair plutôt qu'une page vide.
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

  private frame(dtMs: number): void {
    this.onFrame?.(dtMs);
    this.camera.update(dtMs);
    const fading = this.counters.update(this.camera, dtMs);
    const changed = this.camera.version !== this.lastVersion;
    if (changed) {
      this.lastVersion = this.camera.version;
      this.camera.applyTo(this.world);
      // Lignes à épaisseur écran constante : redessinées quand l'échelle a changé d'un facteur > 1,4.
      if (this.vector.ensureScale(this.camera.scale)) this.lineRebuilds++;
      for (const f of this.onViewChange) f(this.camera);
    }
    if (changed || fading) this.counters.layout(this.camera);
    // Les étiquettes évitent les pions de l'étage affiché.
    if (changed || this.counters.tier !== this.lastTier) {
      this.lastTier = this.counters.tier;
      this.labels.layout(this.camera, this.counters.screenBoxes());
    }
    // Une image de plus à la fin d'un fondu : sinon le dernier état (alpha nul) ne serait jamais dessiné.
    const fadeEnded = this.wasFading && !fading;
    this.wasFading = fading;
    if (fadeEnded) this.counters.layout(this.camera);
    if (changed || fading || fadeEnded || this.needsRender) {
      this.needsRender = false;
      this.app.render();
      this.renders++;
    }
  }

  /** Nombre d'images effectivement dessinées (rendu à la demande). */
  get renderCount(): number {
    return this.renders;
  }

  hitTest(x: number, y: number): HoverInfo | null {
    return this.counters.hitTest(x, y) ?? this.labels.hitTest(x, y);
  }

  stats(): MapStats {
    return {
      fps: Math.round(this.app.ticker.FPS), scale: this.camera.scale, tier: this.counters.tier,
      labels: this.labels.count, counters: this.counters.stats, lineRebuilds: this.lineRebuilds,
    };
  }
}
