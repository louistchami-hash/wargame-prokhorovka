/** Éléments discrets autour de la carte : en-tête, échelle graphique, nord, info-bulle, aide, compteur d'i/s. */
import type { Camera } from "../../render/camera";
import type { MapHit, MapView } from "../../render/MapView";
import type { UnitDef } from "../../schema";
import type { UnitView } from "../../sim/scenario/unitViews";

export function mountHeader(host: HTMLElement, title: string, subtitle: string): void {
  const el = document.createElement("header");
  el.className = "panel header";
  el.innerHTML = `<div class="hd-title"></div><div class="hd-sub"></div>`;
  el.querySelector(".hd-title")!.textContent = title;
  el.querySelector(".hd-sub")!.textContent = subtitle;
  host.appendChild(el);
}

export function mountHelp(host: HTMLElement): void {
  const el = document.createElement("div");
  el.className = "panel help";
  el.innerHTML = "Carte : glisser pour déplacer · molette pour zoomer · Origine : vue d'ensemble · Clic : sélectionner · Maj + clic, Maj + glisser : ajouter, lasso<br>"
    + "Ordres (sélection) : glisser un pion = mouvement · clic droit en boucle = défendre, en trait = attaquer (Z / A pour forcer), L + trait = ligne de front · R : réserve · Espace : tour suivant · Échap";
  host.appendChild(el);
}

const NICE = [50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];

export function mountScaleBar(host: HTMLElement, view: MapView): void {
  const el = document.createElement("div");
  el.className = "panel scalebar";
  el.innerHTML = `<div class="sb-north" title="Nord">N<span>▲</span></div><div class="sb-wrap"><div class="sb-bar"></div><div class="sb-label"></div></div><div class="sb-tier" title="Échelon affiché (zoom sémantique)"></div>`;
  host.appendChild(el);
  const bar = el.querySelector<HTMLElement>(".sb-bar")!;
  const label = el.querySelector<HTMLElement>(".sb-label")!;
  const tier = el.querySelector<HTMLElement>(".sb-tier")!;
  const update = (cam: Camera): void => {
    tier.textContent = view.stats().tier;
    const target = 110 / cam.scale; // mètres pour ~110 px
    let m = NICE[0]!;
    for (const n of NICE) if (n <= target) m = n;
    bar.style.width = `${Math.round(m * cam.scale)}px`;
    label.textContent = m >= 1000 ? `${(m / 1000).toLocaleString("fr-FR")} km` : `${m} m`;
  };
  view.onViewChange.push(update);
  update(view.camera);
}

const ORDER_FR: Record<string, string> = { move: "mouvement", defend: "défendre une zone", attack: "attaque", posture: "réserve" };

/** Info-bulle courte (C §12 révisé) : nom, force, ordre en cours, état. */
export function unitTooltip(
  id: string, views: ReadonlyMap<string, UnitView>, defsById: ReadonlyMap<string, UnitDef>,
  status?: { pips: number; ratio: number; labels: string[] }, g?: { orders: { id: string; kind: string; target: string }[]; tasks: Record<string, unknown>; units: Record<string, { orders: string[] }> } | null,
): { title: string; lines: string[] } {
  const v = views.get(id)!;
  const d = v.def;
  const lines: string[] = [];
  const chain = v.ancestors.slice(-2).map((a) => defsById.get(a)?.shortName ?? a);
  if (chain.length) lines.push(chain.join(" › "));
  if (status) lines.push(`Force ${status.pips}/5 (${Math.round(status.ratio * 100)} %)`);
  if (g) {
    const moving = v.leaves.filter((l) => g.tasks[l]).length;
    const oid = g.units[v.leaves[0] ?? id]?.orders[0];
    const o = [...g.orders].reverse().find((x) => x.target === id) ?? g.orders.find((x) => x.id === oid);
    const parts = [o ? ORDER_FR[o.kind] ?? o.kind : null, moving ? `${moving} en mouvement` : null].filter(Boolean);
    if (parts.length) lines.push(`Ordre : ${parts.join(", ")}`);
  }
  if (status?.labels.length) lines.push(status.labels.join(", "));
  void d;
  return { title: d.name, lines };
}

export function mountTooltip(host: HTMLElement, view: MapView, describeUnit: (id: string) => { title: string; lines: string[] }): void {
  const el = document.createElement("div");
  el.className = "tooltip";
  el.setAttribute("role", "tooltip");
  host.appendChild(el);
  let raf = 0;
  let last: { x: number; y: number } | null = null;
  const canvas = view.app.canvas;
  const show = (): void => {
    raf = 0;
    if (!last || canvas.parentElement?.classList.contains("dragging") || document.querySelector(".dragging")) { el.style.display = "none"; return; }
    const hit: MapHit | null = view.hitTest(last.x, last.y);
    if (!hit) { el.style.display = "none"; return; }
    const info = hit.kind === "unit" ? describeUnit(hit.id) : hit.info;
    el.replaceChildren();
    const t = document.createElement("div");
    t.className = "tt-title";
    t.textContent = info.title;
    el.appendChild(t);
    for (const l of info.lines) {
      const d = document.createElement("div");
      d.textContent = l;
      el.appendChild(d);
    }
    el.style.display = "block";
    const r = host.getBoundingClientRect();
    const x = Math.min(last.x + 14, r.width - el.offsetWidth - 8);
    const y = last.y + 16 + el.offsetHeight > r.height ? last.y - el.offsetHeight - 10 : last.y + 16;
    el.style.transform = `translate(${x}px, ${y}px)`;
  };
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    last = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (!raf) raf = requestAnimationFrame(show);
  });
  canvas.addEventListener("pointerleave", () => { last = null; el.style.display = "none"; });
  view.onViewChange.push(() => { if (last && !raf) raf = requestAnimationFrame(show); });
}

export function mountFpsMeter(host: HTMLElement, view: MapView): void {
  const el = document.createElement("div");
  el.className = "panel fps";
  el.hidden = true;
  host.appendChild(el);
  window.addEventListener("keydown", (e) => { if (e.key === "f" || e.key === "F") el.hidden = !el.hidden; });
  setInterval(() => {
    if (el.hidden) return;
    const s = view.stats();
    el.textContent = `${s.fps} i/s · ${s.scale.toFixed(3)} px/m · ${s.tier}`;
  }, 250);
}
