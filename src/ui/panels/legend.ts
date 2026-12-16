/** Encart de légende (partie C §12), dans un coin de la carte comme sur les miniatures. */
import type { Branch } from "../../schema";
import { AREA_STYLE, COUNTER_INK, LINE_STYLE, SIDE_FILL } from "../../render/palette";
import { counterSvg, LEGEND_TYPES } from "../../render/symbols/nato";

const hex = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;
const G = { w: 30, h: 20, border: 2, ink: COUNTER_INK, shadow: { dx: 1.5, dy: 1.5, alpha: 0.3 } };

function counter(branch: Branch, fill = 0xe6e6e6, dashed = false): string {
  return counterSvg(branch, fill, G, dashed);
}

function lineSwatch(kind: string): string {
  const W = 34;
  const H = 14;
  const y = H / 2;
  const st = LINE_STYLE[kind]!;
  let body = "";
  if (st.casing) body += `<line x1="2" y1="${y}" x2="${W - 2}" y2="${y}" stroke="${hex(st.casing)}" stroke-width="${st.casingPx}" stroke-linecap="round"/>`;
  body += `<line x1="2" y1="${y}" x2="${W - 2}" y2="${y}" stroke="${hex(st.color)}" stroke-width="${st.px}" stroke-linecap="round"/>`;
  if (kind === "rail_embankment") for (let x = 6; x < W - 2; x += 7) body += `<line x1="${x}" y1="${y - 3.4}" x2="${x}" y2="${y + 3.4}" stroke="#111" stroke-width="1.3"/>`;
  if (kind === "at_ditch") for (let x = 5; x < W - 3; x += 7) body += `<polygon points="${x - 2.5},${y} ${x},${y - 4} ${x + 2.5},${y}" fill="${hex(st.color)}"/>`;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

function areaSwatch(kind: string): string {
  const st = AREA_STYLE[kind]!;
  const dash = st.dashed ? ' stroke-dasharray="3 2"' : "";
  return `<svg width="34" height="14" viewBox="0 0 34 14"><rect x="2" y="1.5" width="30" height="11" rx="1.5" fill="${hex(st.fill)}" fill-opacity="${Math.min(1, st.alpha + 0.1)}" stroke="${hex(st.edge ?? st.fill)}" stroke-width="1"${dash}/></svg>`;
}

const heightSwatch = `<svg width="34" height="14" viewBox="0 0 34 14"><polygon points="6,2 11,12 1,12" fill="#1a1a1a"/><text x="13" y="11.5" font-size="9" font-weight="700" fill="#1a1a1a">252.2</text></svg>`;
const bridgeSwatch = `<svg width="34" height="14" viewBox="0 0 34 14"><line x1="2" y1="7" x2="32" y2="7" stroke="${hex(LINE_STYLE.river!.color)}" stroke-width="3"/><line x1="14" y1="2" x2="14" y2="12" stroke="#1c1c1c" stroke-width="1.6"/><line x1="20" y1="2" x2="20" y2="12" stroke="#1c1c1c" stroke-width="1.6"/></svg>`;

export function mountLegend(host: HTMLElement): HTMLElement {
  const el = document.createElement("aside");
  el.className = "panel legend";
  el.setAttribute("aria-label", "Légende");
  const row = (sym: string, label: string): string => `<div class="lg-row"><span class="lg-sym">${sym}</span><span>${label}</span></div>`;
  const sizes: [string, string][] = [["XXXX", "Armée"], ["XXX", "Corps"], ["XX", "Division"], ["X", "Brigade"], ["III", "Régiment"], ["II", "Bataillon"], ["I", "Compagnie"]];
  el.innerHTML = `
    <button class="lg-head" type="button" aria-expanded="true">Légende <span class="lg-caret">▾</span></button>
    <div class="lg-body">
      <div class="lg-grid">
        <div class="lg-col">
          <div class="lg-title">Types d'unités</div>
          ${LEGEND_TYPES.map((t) => row(counter(t.branch), t.label)).join("")}
        </div>
        <div class="lg-col lg-sizes">
          <div class="lg-title">Tailles</div>
          ${sizes.map(([k, v]) => `<div class="lg-row"><b>${k}</b><span>${v}</span></div>`).join("")}
          <div class="lg-title lg-sides-title">Camps</div>
          ${row(counterSvg("infantry", SIDE_FILL.DE, G), "Allemands")}
          ${row(counterSvg("infantry", SIDE_FILL.SU, G), "Soviétiques")}
          ${row(counter("infantry", 0xe6e6e6, true), "Position provisoire")}
        </div>
      </div>
      <details class="lg-terrain-box">
        <summary>Terrain</summary>
        <div class="lg-terrain">
          ${row(lineSwatch("rail_embankment"), "Voie ferrée (remblai)")}
          ${row(lineSwatch("road_main"), "Route principale")}
          ${row(lineSwatch("road_dirt"), "Chemin")}
          ${row(lineSwatch("river"), "Rivière")}
          ${row(bridgeSwatch, "Pont")}
          ${row(lineSwatch("at_ditch"), "Fossé antichar")}
          ${row(areaSwatch("balka"), "Ravin (balka)")}
          ${row(areaSwatch("wood"), "Bois")}
          ${row(areaSwatch("village"), "Village")}
          ${row(areaSwatch("sovkhoz"), "Sovkhoz")}
          ${row(areaSwatch("floodplain"), "Fond de vallée")}
          ${row(heightSwatch, "Cote")}
        </div>
      </details>
    </div>`;
  const head = el.querySelector<HTMLButtonElement>(".lg-head")!;
  head.addEventListener("click", () => {
    const open = el.classList.toggle("collapsed") === false;
    head.setAttribute("aria-expanded", String(open));
  });
  // Écran étroit (téléphone) : légende repliée au départ.
  if (window.innerWidth < 900) {
    el.classList.add("collapsed");
    head.setAttribute("aria-expanded", "false");
  }
  host.appendChild(el);
  return el;
}
