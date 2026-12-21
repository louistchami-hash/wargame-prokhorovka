/**
 * Panneau d'unité (partie C §12) : fiche détaillée de l'unité sélectionnée, ou résumé d'une sélection multiple.
 * Lecture seule à ce jalon ; les ordres arriveront au jalon 3.
 */
import type { ComponentChildren } from "preact";
import { useMemo } from "preact/hooks";
import { COUNTER_INK, SIDE_FILL } from "../../render/palette";
import { counterSvg } from "../../render/symbols/nato";
import type { Provenance, UnitDef } from "../../schema";
import { effectiveValue } from "../../sim/systems/front";
import { opened, selectOnly, selection, toggleOpened } from "../state";
import {
  attritionFor, CONFIDENCE_FR, conditionProvFor, DESIGNATION_FR, fmt, inventoriesFor, POSTURE_FR, SIDE_FR, summarize,
  type PanelData, type UnitSummary,
} from "./unitModel";

export interface PanelActions {
  /** Centre la carte sur l'unité. */
  show(id: string): void;
  /** Initiative de l'unité : réglage propre (null = celui du camp ou de la formation supérieure) et niveau effectif. */
  initiative?: { own(id: string): string | null; effective(id: string): string; set(id: string, level: string | null): void };
}

const INIT_FR: Record<string, string> = { none: "aucune", limited: "limitée", broad: "large" };

const frontValue = (s: NonNullable<PanelData["states"][string]>, data: PanelData): number => effectiveValue(s, data.catalog);

const MINI = { w: 26, h: 17, border: 1.8, ink: COUNTER_INK, shadow: { dx: 1.2, dy: 1.2, alpha: 0.3 } };
const BIG = { w: 44, h: 29, border: 2.4, ink: COUNTER_INK, shadow: { dx: 2, dy: 2, alpha: 0.3 } };

function Counter({ def, big }: { def: UnitDef; big?: boolean }) {
  const svg = useMemo(() => counterSvg(def.branch, SIDE_FILL[def.side], big ? BIG : MINI, true), [def, big]);
  return <span class="up-counter" dangerouslySetInnerHTML={{ __html: svg }} />;
}

function Prov({ p, data }: { p: Provenance | null | undefined; data: PanelData }) {
  if (!p) return null;
  const srcs = (p.source ?? []).map((s) => ({ id: s, ...(data.sources.get(s) ?? { title: s }) }));
  const title = [`Confiance ${p.confidence} : ${CONFIDENCE_FR[p.confidence]}`, p.note, ...srcs.map((s) => `Source : ${s.title}`)].filter(Boolean).join("\n");
  return <span class={`prov prov-${p.confidence}`} title={title}>{p.confidence}</span>;
}

function ProvDetail({ p, data }: { p: Provenance; data: PanelData }) {
  const srcs = (p.source ?? []).map((s) => ({ id: s, ...(data.sources.get(s) ?? { title: s }) }));
  return (
    <span class="prov-detail">
      <Prov p={p} data={data} /> {CONFIDENCE_FR[p.confidence]}
      {srcs.map((s) => (
        <span class="prov-src" key={s.id}>
          {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}
        </span>
      ))}
      {p.note && <details class="prov-more"><summary>note</summary><span class="prov-note">{p.note}</span></details>}
    </span>
  );
}

/** Ordre d'affichage : QG d'abord, puis par échelon, puis par nom (numéros dans l'ordre naturel). */
function byDisplay(data: PanelData) {
  return (a: string, b: string): number => {
    const x = data.defsById.get(a)!;
    const y = data.defsById.get(b)!;
    return (Number(y.isHQ) - Number(x.isHQ)) || (x.level - y.level) || x.shortName.localeCompare(y.shortName, "fr", { numeric: true });
  };
}

function Bar({ label, value, invert }: { label: string; value: number; invert?: boolean }) {
  const good = invert ? 100 - value : value;
  const cls = good >= 65 ? "ok" : good >= 40 ? "mid" : "bad";
  return (
    <div class="up-bar">
      <span class="up-bar-label">{label}</span>
      <span class="up-bar-track"><span class={`up-bar-fill ${cls}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></span>
      <span class="up-bar-val">{fmt(value)}</span>
    </div>
  );
}

function Section({ title, children, aside }: { title: string; children: ComponentChildren; aside?: ComponentChildren }) {
  return (
    <section class="up-sec">
      <h3>{title}{aside && <span class="up-aside">{aside}</span>}</h3>
      {children}
    </section>
  );
}

function EquipmentTable({ s }: { s: UnitSummary }) {
  if (s.groups.length === 0) return <p class="up-muted">Aucun matériel.</p>;
  const anyDamaged = s.groups.some((g) => g.total.damaged > 0);
  const anyRepair = s.groups.some((g) => g.total.inRepair > 0);
  const anyDestroyed = s.groups.some((g) => g.total.destroyed > 0);
  return (
    <table class="up-eq">
      <thead>
        <tr>
          <th />
          <th title="Opérationnel">Opér.</th>
          {anyDamaged && <th title="Endommagé">Endom.</th>}
          {anyRepair && <th title="En réparation (hors de combat ce jour)">En rép.</th>}
          {anyDestroyed && <th title="Détruit">Détr.</th>}
        </tr>
      </thead>
      {s.groups.map((g) => (
        <tbody key={g.label}>
          <tr class="up-eq-group">
            <th>{g.label}</th>
            <td>{g.total.operational}</td>
            {anyDamaged && <td>{g.total.damaged || ""}</td>}
            {anyRepair && <td>{g.total.inRepair || ""}</td>}
            {anyDestroyed && <td>{g.total.destroyed || ""}</td>}
          </tr>
          {g.rows.length > 1 || g.rows[0]!.shortName !== g.label
            ? g.rows.map((r) => (
              <tr key={r.id}>
                <th class="up-eq-item" title={r.name}>{r.shortName}</th>
                <td>{r.stock.operational}</td>
                {anyDamaged && <td>{r.stock.damaged || ""}</td>}
                {anyRepair && <td>{r.stock.inRepair || ""}</td>}
                {anyDestroyed && <td>{r.stock.destroyed || ""}</td>}
              </tr>
            ))
            : null}
        </tbody>
      ))}
    </table>
  );
}

function CombatValueBlock({ s }: { s: UnitSummary }) {
  const rows: [string, number][] = [["Blindés", s.cv.armor], ["Antichars", s.cv.antitank], ["Infanterie", s.cv.infantry], ["Artillerie", s.cv.artillery]];
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div class="up-cv">
      {rows.map(([l, v]) => (
        <div class="up-bar" key={l}>
          <span class="up-bar-label">{l}</span>
          <span class="up-bar-track"><span class="up-bar-fill cv" style={{ width: `${(v / max) * 100}%` }} /></span>
          <span class="up-bar-val">{fmt(v)}</span>
        </div>
      ))}
      <div class="up-cv-total">
        Total pondéré <b>{fmt(s.cv.total)}</b> × état {fmt(s.factor, 2)} = <b>{fmt(s.effective)}</b>
      </div>
      <p class="up-muted small">Calculée à partir du matériel et de l'état ; coefficients provisoires (paramètres de jeu, calibrés au jalon 5).</p>
    </div>
  );
}

function UnitRow({ id, data, onShow }: { id: string; data: PanelData; onShow: (id: string) => void }) {
  const s = summarize(id, data);
  const d = s.view.def;
  return (
    <li class="up-row">
      <button type="button" class="up-row-main" onClick={() => selectOnly([id])} title={d.name}>
        <Counter def={d} />
        <span class="up-row-name"><b>{d.shortName}</b> <span class="up-muted">{d.sizeSymbol}</span><br /><span class="up-row-sub">{d.name}</span></span>
        <span class="up-row-figs">{fmt(s.agg.personnel.present)} h.{s.armorCount > 0 && <><br />{s.armorCount} bl.</>}</span>
      </button>
      <button type="button" class="up-icon" title="Centrer la carte" aria-label={`Centrer la carte sur ${d.shortName}`} onClick={() => onShow(id)}>⌖</button>
    </li>
  );
}

/** Tâche en cours d'un élément, telle que le panneau l'affiche. */
export interface TaskInfo { kind: string; eta_min: number; dest: { x: number; y: number } }


function FrontAndCommand({ id, data, tasks }: { id: string; data: PanelData; tasks: Readonly<Record<string, TaskInfo>> }) {
  const v = data.views.get(id)!;
  const leaves = v.leaves;
  const held = leaves.map((l) => data.states[l]).filter((x) => !!x?.zone);
  const area = held.reduce((a, x) => a + x!.zone!.area_km2, 0);
  const value = held.reduce((a, x) => a + frontValue(x!, data), 0);
  const leaf = v.isLeaf ? data.states[id]?.zone : undefined;
  const moving = leaves.filter((l) => tasks[l]);
  const eta = moving.reduce((a, l) => Math.max(a, tasks[l]!.eta_min), 0);
  const src = v.isLeaf ? id : leaves.find((l) => data.defsById.get(l)!.hqOf === id);
  const link = src ? data.states[src]?.command : undefined;
  return (
    <>
      <div>
        Zone tenue : {area > 0
          ? <><b>{fmt(area, 1)} km²</b>{leaf ? <> ({fmt(leaf.width_km, 1)} × {fmt(leaf.depth_km, 1)} km)</> : null} · densité {fmt(value / area, 1)} / km²</>
          : <span class="up-muted">aucune</span>}
        {!v.isLeaf && held.length > 0 && <span class="up-muted"> · {held.length} éléments en zone</span>}
      </div>
      {moving.length > 0 && (
        <div>En mouvement : <b>{moving.length}</b> élément{moving.length > 1 ? "s" : ""}, arrivée estimée dans {fmt(eta)} min</div>
      )}
      {link && (
        <div>
          Lien au QG : <b class={link.linkQuality >= 0.999 ? "" : link.linkQuality >= 0.5 ? "warn" : "bad"}>{link.linkQuality >= 0.999 ? "bon" : link.linkQuality >= 0.5 ? "dégradé" : link.linkQuality >= 0.2 ? "faible" : "rompu"}</b>
          {" "}<span class="up-muted">({fmt(link.distanceToHQ_m / 1000, 1)} km du QG)</span>
        </div>
      )}
    </>
  );
}

function SingleUnit({ id, data, actions, tasks }: { id: string; data: PanelData; actions: PanelActions; tasks: Readonly<Record<string, TaskInfo>> }) {
  const s = summarize(id, data);
  const v = s.view;
  const d = v.def;
  const state = v.isLeaf ? data.states[id] : undefined;
  const invs = inventoriesFor(id, data);
  const attr = attritionFor(id, data);
  const condProv = conditionProvFor(id, data);
  const isOpen = opened.value.has(id);
  const p = s.agg.personnel;
  return (
    <div class="up-body">
      <nav class="up-crumbs" aria-label="Rattachement">
        {v.ancestors.map((a, i) => (
          <span key={a}>
            {i > 0 && <span class="up-sep">›</span>}
            <button type="button" class="up-link" onClick={() => selectOnly([a])} title={data.defsById.get(a)?.name}>{data.defsById.get(a)?.shortName ?? a}</button>
          </span>
        ))}
      </nav>
      <div class="up-head">
        <Counter def={d} big />
        <div>
          <h2>{d.name}</h2>
          <div class="up-sub">
            {DESIGNATION_FR[d.designation]} · {d.sizeSymbol} · camp {SIDE_FR[d.side]}{d.motorized ? " · motorisé" : ""} <Prov p={d.prov} data={data} />
          </div>
          {d.commander && <div class="up-cmd">{d.commander.rank} {d.commander.name} <Prov p={d.commander.prov} data={data} /></div>}
        </div>
      </div>
      <div class="up-actions">
        <button type="button" onClick={() => actions.show(id)}>Centrer la carte</button>
        {!v.isLeaf && <button type="button" onClick={() => toggleOpened(id)}>{isOpen ? "Refermer sur la carte" : "Ouvrir sur la carte"}</button>}
      </div>
      {actions.initiative && (
        <label class="up-init" title="Initiative des subordonnés : aucune (exécution stricte), limitée (s'arrêter et se déployer au contact, éviter l'empilement, se mettre à couvert), large (en plus, réactions locales au combat, jalon 5)">
          Initiative
          <select value={actions.initiative.own(id) ?? ""} onChange={(e) => actions.initiative!.set(id, (e.target as HTMLSelectElement).value || null)}>
            <option value="">héritée ({INIT_FR[actions.initiative.effective(id)]})</option>
            <option value="none">aucune</option>
            <option value="limited">limitée</option>
            <option value="broad">large</option>
          </select>
        </label>
      )}

      <Section title="Effectifs" aside={<Prov p={attr?.prov} data={data} />}>
        <div class="up-figs">
          <div><b>{fmt(p.present)}</b> hommes présents</div>
          {(p.killed + p.wounded + p.missing > 0) && <div class="up-muted">{fmt(p.killed)} tués · {fmt(p.wounded)} blessés · {fmt(p.missing)} disparus</div>}
          {attr && <div class="up-muted small">Organigramme théorique diminué de l'usure des combats précédents ({fmt(attr.value * 100)} %).</div>}
        </div>
      </Section>

      <Section title="Matériel" aside={s.armorCount > 0 ? `${s.armorCount} blindés opérationnels` : undefined}>
        <EquipmentTable s={s} />
        <div class="up-inv">
          {invs.length > 0
            ? invs.map((inv) => (
              <div key={`${inv.unit}|${inv.asOf}`} class="small">
                Inventaire constaté de {data.defsById.get(inv.unit)?.shortName ?? inv.unit} ({inv.asOf}) : <ProvDetail p={inv.prov} data={data} />
              </div>
            ))
            : null}
          <div class="small up-muted">
            {invs.length > 0 ? "Le reste" : "Matériel"} : organigramme théorique de 1943 (estimation C){attr ? `, diminué de ${fmt(attr.value * 100)} %` : ""}.
          </div>
        </div>
      </Section>

      <Section title="État" aside={<Prov p={condProv} data={data} />}>
        <Bar label="Moral" value={s.agg.morale} />
        <Bar label="Cohésion" value={s.agg.cohesion} />
        <Bar label="Fatigue" value={s.agg.fatigue} invert />
        <Bar label="Expérience" value={s.agg.experience} />
      </Section>

      <Section title="Ravitaillement">
        <Bar label="Munitions" value={s.agg.ammo} />
        <Bar label="Carburant" value={s.agg.fuel} />
        <div class="small up-muted">
          {s.inSupply === v.leaves.length ? "Ravitaillé" : `${s.inSupply} éléments ravitaillés sur ${v.leaves.length}`}
        </div>
      </Section>

      <Section title="Posture et zone">
        <div class="up-figs">
          {state
            ? <div>Posture : <b>{POSTURE_FR[state.posture]}</b></div>
            : <div>Postures : {s.postures.map((x, i) => <span key={x.posture}>{i > 0 ? ", " : ""}{POSTURE_FR[x.posture]} ({x.n})</span>)}</div>}
          <FrontAndCommand id={id} data={data} tasks={tasks} />
        </div>
      </Section>

      <Section title="Valeur de combat">
        <CombatValueBlock s={s} />
      </Section>

      {d.companies && d.companies.length > 0 && (
        <Section title="Compagnies">
          <ul class="up-companies">
            {d.companies.map((c) => (
              <li key={c.id}>
                <b>{c.name}</b> : {Object.entries(c.equipment).map(([e, n]) => `${n} ${data.catalog.get(e)?.shortName ?? e}`).join(", ")} <Prov p={c.prov} data={data} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {!v.isLeaf && (
        <Section title={`Subordonnés (${v.children.length})`}>
          <ul class="up-list">
            {[...v.children].sort(byDisplay(data)).map((c) => <UnitRow key={c} id={c} data={data} onShow={actions.show} />)}
          </ul>
        </Section>
      )}
    </div>
  );
}

function MultiSelection({ ids, data, actions }: { ids: readonly string[]; data: PanelData; actions: PanelActions }) {
  // Les unités incluses dans une autre unité sélectionnée ne sont comptées qu'une fois.
  const set = new Set(ids);
  const top = ids.filter((id) => !data.views.get(id)!.ancestors.some((a) => set.has(a)));
  const sums = top.map((id) => summarize(id, data));
  const bySide = new Map<string, number>();
  for (const id of ids) {
    const side = data.defsById.get(id)!.side;
    bySide.set(side, (bySide.get(side) ?? 0) + 1);
  }
  const men = sums.reduce((a, s) => a + s.agg.personnel.present, 0);
  const armor = sums.reduce((a, s) => a + s.armorCount, 0);
  const cv = sums.reduce((a, s) => a + s.effective, 0);
  return (
    <div class="up-body">
      <div class="up-head">
        <div>
          <h2>{ids.length} unités sélectionnées</h2>
          <div class="up-sub">{[...bySide].map(([s, n]) => `${n} ${SIDE_FR[s] ?? s}${n > 1 ? "s" : ""}`).join(" · ")}</div>
        </div>
      </div>
      <Section title="Ensemble">
        <div class="up-figs">
          <div><b>{fmt(men)}</b> hommes présents</div>
          <div><b>{armor}</b> blindés opérationnels</div>
          <div>Valeur de combat (× état) : <b>{fmt(cv)}</b></div>
        </div>
      </Section>
      <Section title="Unités">
        <ul class="up-list">
          {[...ids].sort(byDisplay(data)).map((id) => <UnitRow key={id} id={id} data={data} onShow={actions.show} />)}
        </ul>
      </Section>
    </div>
  );
}

export function UnitPanel({ data, actions, tasks }: { data: PanelData; actions: PanelActions; tasks: Readonly<Record<string, TaskInfo>> }) {
  const ids = selection.value;
  if (ids.length === 0) return null;
  return (
    <aside class="panel unit-panel" aria-label="Panneau d'unité">
      <button type="button" class="up-close" title="Fermer (Échap)" aria-label="Fermer le panneau" onClick={() => selectOnly([])}>×</button>
      {ids.length === 1
        ? <SingleUnit key={ids[0]} id={ids[0]!} data={data} actions={actions} tasks={tasks} />
        : <MultiSelection ids={ids} data={data} actions={actions} />}
    </aside>
  );
}
