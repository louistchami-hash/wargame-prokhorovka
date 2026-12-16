/**
 * Vue de la carte : application Pixi, conteneur « monde » (en mètres, y inversé) et surcouche écran.
 * Ne contient que de l'affichage ; l'état d'interface (sélection, formations ouvertes) lui est transmis.
 */
import { Application, Container, Graphics } from "pixi.js";
import type { ScenarioData } from "../client/scenarioData";
import { Camera } from "./camera";
import type { UnitState, Vec2 } from "../schema";
import type { UnitView } from "../sim/scenario/unitViews";
import type { InfluenceModel } from "../sim/systems/influence";
import { CounterLayer, installCounterFont, type CounterStatus } from "./layers/counters";
import { LinkLayer } from "./layers/links";
import { footprintHandles, OrderLayer, type Handle, type Label, type OrderLike, type OrderPreview, type TaskLike } from "./layers/orders";
import { TerritoryLayer } from "./layers/territory";
import { ZoneLayer } from "./layers/zones";
import { BitmapText } from "pixi.js";
import { LabelLayer, type HoverInfo } from "./layers/labels";
import { buildReliefSprite } from "./layers/relief";
import { TerrainVectorLayer } from "./layers/terrainVector";
import { ORDER_STYLE, SELECTION_COLOR, scaleBucket } from "./palette";

/** Calques optionnels (C §12 révisé) : zones de toutes les unités affichées, liens au QG, densité des zones tenues. */
export interface MapLayers { zones: boolean; links: boolean; density: boolean }

export type MapHit = { kind: "unit"; id: string } | { kind: "place"; info: HoverInfo };

export interface MapStats { fps: number; scale: number; tier: string; labels: { total: number; visible: number }; counters: { visible: number; created: number; level: number }; lineRebuilds: number; renders: number }

export class MapView {
  readonly camera: Camera;
  private readonly world = new Container();
  private readonly overlay = new Container();
  private readonly vector: TerrainVectorLayer;
  private readonly labels: LabelLayer;
  readonly counters: CounterLayer;
  private territory: TerritoryLayer | null = null;
  private zones: ZoneLayer | null = null;
  private influence: InfluenceModel | null = null;
  private readonly links: LinkLayer;
  private readonly labelLayer = new Container();
  private labelPool: BitmapText[] = [];
  private orderLabels: Label[] = [];
  private layers: MapLayers = { zones: false, links: false, density: false };
  private hovered: string | null = null;
  private zoneCache = new Map<string, ReturnType<InfluenceModel["zones"]>>();
  private readonly orders = new OrderLayer();
  private readonly handleG = new Graphics();
  private readonly lasso = new Graphics();
  private views: ReadonlyMap<string, UnitView>;
  private tasks: Readonly<Record<string, TaskLike>> = {};
  private orderList: readonly OrderLike[] = [];
  private selected: ReadonlySet<string> = new Set();
  private preview: OrderPreview | null = null;
  private handles: Handle[] = [];
  private blinkOn = true;
  private blinkClock = 0;
  /** Liens et ordres sont dessinés en mètres : redessinés seulement si ceci change. */
  private worldOverlayKey = "";
  private overlayVersion = 0;
  private states: Readonly<Record<string, UnitState>>;
  private readonly territoryHost: Container;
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
    this.territoryHost = new Container();
    this.world.addChild(this.territoryHost);
    this.links = new LinkLayer(data.defsById);
    this.world.addChild(this.links.g, this.orders.g);
    this.states = data.states;
    this.views = data.views;
    this.labels = new LabelLayer(data.terrain);
    installCounterFont();
    this.counters = new CounterLayer(app.renderer, data.views, data.defsById);
    this.overlay.addChild(this.labels.container, this.counters.container, this.labelLayer, this.handleG, this.lasso);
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
    this.selected = ids;
    this.overlayVersion++;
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

  /** Nouvel état des éléments (bac à sable) : positions, fronts, liens ; les pions glissent vers leur nouvelle place. */
  setLive(states: Readonly<Record<string, UnitState>>, views: ReadonlyMap<string, UnitView>): void {
    this.states = states;
    this.views = views;
    this.stateVersion++;
    this.counters.setViews(views);
    this.zoneCache.clear();
    this.needsRender = true;
  }

  /** Modèle d'influence (territoire, zones), fourni par le client une fois la partie créée. */
  setInfluence(m: InfluenceModel): void {
    this.influence = m;
    this.territory = new TerritoryLayer(m.territoryGrid);
    this.zones = new ZoneLayer(m.zoneGrid);
    this.territoryHost.addChild(this.territory.container, this.zones.container);
    this.needsRender = true;
  }

  setLayers(l: MapLayers): void {
    this.layers = l;
    this.overlayVersion++;
    this.needsRender = true;
  }

  /** Unité survolée : sa zone et son lien au QG s'affichent. */
  setHovered(id: string | null): void {
    if (id === this.hovered) return;
    this.hovered = id;
    this.overlayVersion++;
    this.needsRender = true;
  }

  /** État affiché sur les pions. */
  setCounterStatus(m: ReadonlyMap<string, CounterStatus>): void {
    this.counters.setStatus(m);
    this.needsRender = true;
  }

  /** Zones des pions affichés (partage dans chaque camp), mises en cache tant que la coupe et l'état ne changent pas. */
  private visibleZones(only?: readonly string[]): ReturnType<InfluenceModel["zones"]> {
    if (!this.influence) return [];
    const level = this.counters.stats.level;
    const ids = [...this.counters.visibleIds].sort();
    const key = `${this.stateVersion}|${level}|${ids.join(",")}|${only ? only.join(",") : "*"}`;
    let z = this.zoneCache.get(key);
    if (!z) {
      z = this.influence.zones(ids, this.views, this.states, level, only ? new Set(only) : undefined);
      if (this.zoneCache.size > 24) this.zoneCache.clear();
      this.zoneCache.set(key, z);
    }
    return z;
  }

  /** Préchauffe les noyaux d'influence et le territoire quand la carte est au repos (le survol devient instantané). */
  private warmTimer: ReturnType<typeof setTimeout> | undefined;
  private warmedFor = -1;
  private warmUp(): void {
    if (this.warmedFor === this.stateVersion) return;
    clearTimeout(this.warmTimer);
    this.warmTimer = setTimeout(() => { this.warmedFor = this.stateVersion; this.visibleZones([]); }, 400);
  }

  /** Tâches en cours et ordres donnés (affichage des ordres planifiés). */
  setTasks(tasks: Readonly<Record<string, TaskLike>>, orders: readonly OrderLike[]): void {
    this.tasks = tasks;
    this.orderList = orders;
    this.overlayVersion++;
    this.needsRender = true;
  }

  /** Aperçu d'un ordre en cours de geste (null : aucun). */
  setPreview(p: OrderPreview | null): void {
    this.preview = p;
    this.overlayVersion++;
    this.needsRender = true;
  }

  /** Poignée sous le point écran. */
  hitHandle(x: number, y: number): Handle | null {
    for (const h of this.handles) {
      const p = this.camera.worldToScreen(h.pos.x, h.pos.y);
      if (Math.hypot(p.x - x, p.y - y) <= 9) return h;
    }
    return null;
  }

  /** Position monde affichée d'un pion (ou de la vue si le pion n'est pas affiché). */
  worldPosOf(id: string): Vec2 | null {
    return this.counters.displayedWorld(id) ?? this.views.get(id)?.pos ?? null;
  }

  /** Le point écran est-il dans la zone d'opération de la formation ? */
  formationContains(id: string, sx: number, sy: number): boolean {
    const p: Vec2 = this.camera.screenToWorld(sx, sy);
    if (!this.influence) return false;
    // Zone de la formation parmi ses voisines (elle est ouverte : ce sont ses éléments qui sont affichés).
    const v = this.views.get(id);
    if (!v) return false;
    const g = this.influence.zoneGrid;
    const mine = [...this.counters.visibleIds].filter((u) => u === id || (this.views.get(u)?.ancestors.includes(id) ?? false)).sort();
    const c = Math.floor((p.x - g.minX) / g.cell);
    const r = Math.floor((p.y - g.minY) / g.cell);
    if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return false;
    const i = r * g.cols + c;
    return this.visibleZones(mine).some((z) => z.s[i]! > 0);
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
    if (this.territory && this.influence) {
      const m = this.influence;
      this.territory.update(this.stateVersion, this.camera.scale, () => m.territory(this.states));
    }
    // Clignotement des liens rompus.
    if (this.links.blinking) {
      this.blinkClock += dtMs;
      if (this.blinkClock > 450) { this.blinkClock = 0; this.blinkOn = !this.blinkOn; this.needsRender = true; }
    }
    const fadeEnded = this.wasAnimating && !animating;
    this.wasAnimating = animating;
    if (changed || animating || fadeEnded || this.needsRender) {
      this.counters.layout(this.camera);
      const cam = this.camera;
      const toScreen = (p: Vec2): { x: number; y: number } => cam.worldToScreen(p.x, p.y);
      // Zones, liens et ordres en mètres : redessinés si l'état, la coupe, le survol, la sélection, l'aperçu, le clignotement ou
      // l'échelle (par paliers) changent ; masqués pendant les animations des pions et redessinés à la fin.
      const b = scaleBucket(cam.scale);
      this.links.g.visible = !animating;
      this.orders.g.visible = !animating || this.preview !== null;
      const key = `${this.stateVersion}|${b}|${this.counters.cutVersion}|${this.overlayVersion}|${this.blinkOn}`;
      if (!animating && key !== this.worldOverlayKey) {
        this.worldOverlayKey = key;
        this.drawWorldOverlays(1 / b);
        this.warmUp();
      } else if (animating && this.preview !== null && key !== this.worldOverlayKey) {
        this.worldOverlayKey = "";
        this.orderLabels = this.orders.draw([], [], this.preview, 1 / b);
      }
      this.layoutOrderLabels();
      this.handleG.clear();
      for (const h of this.handles) {
        const p = toScreen(h.pos);
        this.handleG.circle(p.x, p.y, 6);
      }
      if (this.handles.length) this.handleG.fill({ color: ORDER_STYLE.handle }).stroke({ color: ORDER_STYLE.handleEdge, width: 2 });
    }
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

  /** Zones (survol, calque), liens (survol, calque), ordres des unités sélectionnées. */
  private drawWorldOverlays(px: number): void {
    const vis = this.counters.visibleIds;
    // Zones : toutes avec le calque, sinon celle de l'unité survolée (ou de la formation qui la contient).
    if (this.zones) {
      const h = this.hovered;
      const shown = this.layers.zones || this.layers.density ? this.visibleZones() : h ? this.visibleZones([h]) : [];
      this.zones.draw(`${this.stateVersion}|${this.counters.cutVersion}|${this.layers.zones}|${this.hovered}|${px}`, shown, this.hovered, px);
    }
    // Liens au QG : tous avec le calque, sinon celui de l'unité survolée.
    const linkIds = this.layers.links ? vis : new Set(this.hovered && vis.has(this.hovered) ? [this.hovered] : []);
    const posR = (id: string): { x: number; y: number } | null => {
      const p = this.counters.displayedWorld(id);
      return p ? { x: p.x, y: -p.y } : null;
    };
    this.links.draw(linkIds, this.views, this.states, posR, this.blinkOn, px, vis);
    // Ordres des unités sélectionnées : leur dernier ordre et ceux de leurs éléments en cours, chemins restants.
    const sel = [...this.selected].sort();
    const orderIds = new Set<string>();
    const paths: Vec2[][] = [];
    for (const id of sel) {
      const last = [...this.orderList].reverse().find((o) => o.target === id);
      if (last) orderIds.add(last.id);
      const v = this.views.get(id);
      for (const l of v?.leaves ?? []) {
        const t = this.tasks[l];
        if (t) orderIds.add(t.orderId);
      }
      // Son chemin : celui de l'élément, ou celui du QG de la formation (un seul trait).
      const lead = v?.isLeaf ? id : (v?.leaves.find((l) => this.views.get(l)?.def.hqOf === id) ?? v?.leaves.find((l) => this.tasks[l]));
      const t = lead ? this.tasks[lead] : undefined;
      const from = lead ? this.states[lead]?.pos : undefined;
      if (t && from && t.path.length) paths.push([from, ...t.path]);
    }
    const orders = this.orderList.filter((o) => orderIds.has(o.id));
    this.orderLabels = this.orders.draw(orders, paths, this.preview, px);
    // Poignées de l'empreinte d'une formation ou d'un élément sélectionné seul.
    this.handles = sel.length === 1 ? orders.filter((o) => o.target === sel[0]).flatMap((o) => footprintHandles(sel[0]!, o)) : [];
  }

  private layoutOrderLabels(): void {
    const labels = this.orderLabels;
    while (this.labelPool.length < labels.length) {
      const t = new BitmapText({ text: "", style: { fontFamily: "pion", fontSize: 11 } });
      this.labelPool.push(t);
      this.labelLayer.addChild(t);
    }
    this.labelPool.forEach((t, i) => {
      const l = labels[i];
      t.visible = !!l;
      if (!l) return;
      if (t.text !== l.text) t.text = l.text;
      const p = this.camera.worldToScreen(l.at.x, l.at.y);
      t.anchor.set(l.align === "left" ? 0 : l.align === "right" ? 1 : 0.5, 0.5);
      t.position.set(Math.round(p.x + l.dx), Math.round(p.y + l.dy));
    });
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
