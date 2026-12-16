/**
 * Validation de toutes les données de `data/` : schéma Zod de chaque fichier, puis vérifications
 * croisées (références de sources, fichiers référencés, unicité).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { z } from "zod";
import { LocalProjection } from "../../src/sim/core/geo/projection";
import {
  DeploymentBaked, DeploymentGeoJson, ElevationFile, EquipmentCatalog, ToeFile, OobFile, ScenarioFile, SourcesFile, TerrainData, TerrainGeoJson, TerrainTypesFile,
} from "../../src/schema";
import { bakeSourcesHash, loadScenarioSources } from "./scenario-files";

export interface FileReport { file: string; kind: string; ok: boolean; errors: string[]; warnings: string[] }
export interface ValidationReport { files: FileReport[]; errors: number; warnings: number }

interface Rule { kind: string; match: (name: string, path: string) => boolean; schema?: z.ZodType; pendingMilestone?: number }

const RULES: Rule[] = [
  { kind: "sources", match: (n) => n === "sources.json", schema: SourcesFile },
  { kind: "scenario", match: (n) => n === "scenario.json", schema: ScenarioFile },
  { kind: "oob", match: (n) => /^oob\.(de|su)\.json$/.test(n), schema: OobFile },
  { kind: "equipment", match: (n) => n === "equipment.json", schema: EquipmentCatalog },
  { kind: "terrain", match: (n) => n === "terrain.geojson", schema: TerrainGeoJson },
  { kind: "deployment", match: (n) => n === "deployment.geojson", schema: DeploymentGeoJson },
  { kind: "terrain-types", match: (n) => n === "terrain-types.json", schema: TerrainTypesFile },
  { kind: "toe", match: (n, p) => /^toe-.*\.json$/.test(n) && /[\\/]toe[\\/]/.test(p), schema: ToeFile },
  { kind: "baked-terrain", match: (n, p) => n === "terrain.json" && /[\\/]baked[\\/]/.test(p), schema: TerrainData },
  { kind: "baked-deployment", match: (n, p) => n === "deployment.json" && /[\\/]baked[\\/]/.test(p), schema: DeploymentBaked },
  { kind: "baked-elevation", match: (n, p) => n === "elevation.json" && /[\\/]baked[\\/]/.test(p), schema: ElevationFile },
  { kind: "ai-plan", match: (n) => /^ai-plan\.(de|su)\.json$/.test(n), pendingMilestone: 7 },
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name.endsWith(".src")) continue; // données brutes téléchargées (altitude)
      walk(p, out);
    } else if (/\.(geo)?json$/.test(name)) out.push(p);
  }
  return out;
}

/** Collecte toutes les références `source: [...]` d'un document JSON, avec leur chemin. */
function collectSourceRefs(v: unknown, path: string, out: { id: string; path: string }[]): void {
  if (Array.isArray(v)) v.forEach((x, i) => collectSourceRefs(x, `${path}[${i}]`, out));
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) {
      if (k === "source" && Array.isArray(x)) x.forEach((id, i) => typeof id === "string" && out.push({ id, path: `${path}.source[${i}]` }));
      else collectSourceRefs(x, `${path}.${k}`, out);
    }
  }
}

type Parsed = Map<string, { kind: string; data: unknown }>;

/** Vérifications croisées terrain / déploiement / ordre de bataille / cuisson d'un scénario. */
function checkScenarioGeo(dir: string, s: ScenarioFile, byFile: Map<string, FileReport>, parsed: Parsed, scenRep: FileReport): void {
  const get = <T>(rel: string): { rep: FileReport; data: T } | null => {
    const p = join(dir, rel);
    const d = parsed.get(p);
    const rep = byFile.get(p);
    return d && rep ? { rep, data: d.data as T } : null;
  };
  const dataRoot = dirname(dirname(dir));
  const typesP = join(dataRoot, s.map.terrainTypes);
  const types = parsed.get(typesP)?.data as TerrainTypesFile | undefined;
  if (!types) scenRep.errors.push(`types de terrain illisibles : ${s.map.terrainTypes}`);
  const proj = new LocalProjection(s.map.origin);
  const ext = s.map.extent_m;
  const inside = (c: readonly number[]): boolean => {
    const p = proj.forward({ lon: c[0]!, lat: c[1]! });
    return p.x >= ext.minX && p.x <= ext.maxX && p.y >= ext.minY && p.y <= ext.maxY;
  };

  const terrain = get<TerrainGeoJson>(s.map.terrain);
  if (!terrain) scenRep.errors.push(`terrain absent ou invalide : ${s.map.terrain}`);
  else if (types) {
    const areaIds = new Set(types.areas.map((a) => a.id));
    const lineIds = new Set(types.lines.map((l) => l.id));
    for (const f of terrain.data.features) {
      const p = f.properties;
      if (p.layer === "area" && !areaIds.has(p.type)) terrain.rep.errors.push(`${p.id} : type de zone inconnu « ${p.type} »`);
      if (p.layer === "line" && !lineIds.has(p.type)) terrain.rep.errors.push(`${p.id} : type de ligne inconnu « ${p.type} »`);
      if ((p.layer === "place" || p.layer === "crossing") && f.geometry.type === "Point" && !inside(f.geometry.coordinates)) {
        terrain.rep.errors.push(`${p.id} : hors de l'emprise du scénario`);
      }
    }
  }

  // Catalogue de matériel et organigrammes (partagés)
  const catalog = parsed.get(join(dataRoot, "equipment", "equipment.json"))?.data as EquipmentCatalog | undefined;
  const equipIds = new Set((catalog?.types ?? []).map((t) => t.id));
  const toes = new Map<string, { equipment: Record<string, number> }>();
  for (const d of parsed.values()) if (d.kind === "toe") for (const t of (d.data as ToeFile).templates) toes.set(t.id, t);
  if (!catalog) scenRep.errors.push("catalogue de matériel illisible (data/equipment/equipment.json)");
  for (const [p, d] of parsed) {
    if (d.kind !== "toe") continue;
    for (const t of (d.data as ToeFile).templates) for (const e of Object.keys(t.equipment)) if (catalog && !equipIds.has(e)) byFile.get(p)?.errors.push(`${t.id} : matériel inconnu « ${e} »`);
  }

  // Ordre de bataille : unicité, parents, niveaux, camp
  const defs = new Map<string, { side: string; level: number; parent: string | null; file: FileReport }>();
  for (const side of ["de", "su"]) {
    const oob = get<OobFile>(`oob.${side}.json`);
    if (!oob) continue;
    for (const d of oob.data.defs) {
      if (defs.has(d.id)) oob.rep.errors.push(`unité en double : ${d.id}`);
      if (d.side !== oob.data.side) oob.rep.errors.push(`${d.id} : camp ${d.side} dans le fichier ${oob.data.side}`);
      if (d.level >= s.scale.levels.length) oob.rep.errors.push(`${d.id} : niveau ${d.level} inexistant`);
      defs.set(d.id, { side: d.side, level: d.level, parent: d.originalParentId, file: oob.rep });
    }
  }
  // Organigrammes, inventaires
  const inventoryKeys = new Set<string>();
  const children = new Map<string, string[]>();
  for (const [id, d] of defs) if (d.parent) children.set(d.parent, [...(children.get(d.parent) ?? []), id]);
  const ancestors = (id: string): string[] => { const out: string[] = []; let p = defs.get(id)?.parent ?? null; while (p) { out.push(p); p = defs.get(p)?.parent ?? null; } return out; };
  for (const side of ["de", "su"]) {
    const oob = get<OobFile>(`oob.${side}.json`);
    if (!oob) continue;
    for (const d of oob.data.defs) {
      if (d.toeRef && !toes.has(d.toeRef)) oob.rep.errors.push(`${d.id} : organigramme inconnu « ${d.toeRef} »`);
      if (d.level >= s.scale.maneuverLevel && !children.has(d.id) && !d.toeRef) oob.rep.errors.push(`${d.id} : élément manœuvrable sans organigramme (toeRef)`);
    }
    const covered = new Map<string, string>();  // "unité|matériel" → inventaire
    for (const inv of oob.data.inventories) {
      if (!defs.has(inv.unit)) { oob.rep.errors.push(`inventaire : unité inconnue ${inv.unit}`); continue; }
      for (const e of Object.keys(inv.inRepair ?? {})) if (catalog && !equipIds.has(e)) oob.rep.errors.push(`inventaire de ${inv.unit} : matériel inconnu « ${e} »`);
      for (const e of Object.keys(inv.equipment)) {
        if (catalog && !equipIds.has(e)) oob.rep.errors.push(`inventaire de ${inv.unit} : matériel inconnu « ${e} »`);
        const k = `${inv.unit}|${e}`;
        if (covered.has(k)) oob.rep.errors.push(`inventaire de ${inv.unit} : « ${e} » figure deux fois`);
        covered.set(k, inv.unit);
        inventoryKeys.add(k);
      }
    }
    // Un même matériel ne peut pas être inventorié à la fois pour une formation et pour l'un de ses descendants.
    for (const k of covered.keys()) {
      const [u, e] = k.split("|") as [string, string];
      for (const a of ancestors(u)) if (covered.has(`${a}|${e}`)) oob.rep.errors.push(`inventaires imbriqués pour « ${e} » : ${a} et ${u}`);
    }
  }
  // Options, usure, état de départ, renforts
  for (const o of s.options) for (const c of o.choices) for (const p of c.patches) {
    if (p.op === "setInventory" && !inventoryKeys.has(`${p.unit}|${p.equipment}`)) scenRep.errors.push(`option ${o.id}/${c.id} : aucun inventaire de « ${p.equipment} » pour ${p.unit}`);
    if ((p.op === "removeUnit" || p.op === "setEquipment") && !defs.has(p.unit)) scenRep.errors.push(`option ${o.id}/${c.id} : unité inconnue ${p.unit}`);
  }
  for (const [side, cfg] of Object.entries(s.sides)) {
    for (const k of [...Object.keys(cfg.attritionByDivision ?? {}), ...Object.keys(cfg.conditionByDivision ?? {})]) {
      const d = defs.get(k);
      if (!d) scenRep.errors.push(`${side} : division inconnue « ${k} » (usure ou état de départ)`);
      else if (d.level !== 2) scenRep.errors.push(`${side} : « ${k} » n'est pas au niveau division`);
    }
    for (const r of cfg.reinforcements) if (!defs.has(r.unit)) scenRep.errors.push(`${side} : renfort inconnu ${r.unit}`);
  }

  for (const [id, d] of defs) {
    if (d.parent === null) continue;
    const p = defs.get(d.parent);
    if (!p) d.file.errors.push(`${id} : parent inconnu ${d.parent}`);
    else {
      if (p.side !== d.side) d.file.errors.push(`${id} : parent d'un autre camp`);
      if (p.level >= d.level) d.file.errors.push(`${id} : le parent ${d.parent} doit être d'un niveau supérieur (indice plus petit)`);
    }
  }

  const deploy = get<DeploymentGeoJson>(s.map.deployment);
  if (deploy) {
    for (const f of deploy.data.features) {
      if (!defs.has(f.properties.unit)) deploy.rep.errors.push(`unité inconnue dans l'ordre de bataille : ${f.properties.unit}`);
      if (!inside(f.geometry.coordinates)) deploy.rep.errors.push(`${f.properties.unit} : hors de l'emprise du scénario`);
    }
  }

  // Cuisson : présente et à jour
  const bakedT = get<TerrainData>(join(s.map.baked, "terrain.json"));
  const bakedD = get<DeploymentBaked>(join(s.map.baked, "deployment.json"));
  if (!bakedT || !bakedD) {
    scenRep.errors.push("données cuites absentes ou invalides : lancer npm run bake");
    return;
  }
  try {
    const hash = bakeSourcesHash(loadScenarioSources(basename(dir)));
    if (bakedT.data.meta.sourcesHash !== hash || bakedD.data.meta.sourcesHash !== hash) {
      bakedT.rep.errors.push("cuisson périmée (les sources ont changé) : lancer npm run bake");
    }
  } catch (e) {
    scenRep.errors.push(`empreinte des sources incalculable : ${(e as Error).message}`);
  }
  const e = bakedT.data.elevation;
  const elev = get<ElevationFile>(join(s.map.baked, e.file));
  if (!elev) bakedT.rep.errors.push(`${e.file} absent ou invalide`);
  else if (elev.data.cols !== e.cols || elev.data.rows !== e.rows) bakedT.rep.errors.push(`${e.file} : dimensions différentes de terrain.json`);
}

export function validateDataDir(root: string): ValidationReport {
  const files = existsSync(root) ? walk(root) : [];
  const reports: FileReport[] = [];
  const parsed = new Map<string, { kind: string; data: unknown }>();

  for (const f of files) {
    const rel = relative(root, f);
    const rule = RULES.find((r) => r.match(basename(f), f));
    const rep: FileReport = { file: rel, kind: rule?.kind ?? "?", ok: true, errors: [], warnings: [] };
    reports.push(rep);
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(f, "utf8"));
    } catch (e) {
      rep.errors.push(`JSON invalide : ${(e as Error).message}`);
      continue;
    }
    if (!rule) {
      rep.errors.push("type de fichier inconnu : ajouter une règle dans tools/lib/validate.ts");
      continue;
    }
    if (!rule.schema) {
      rep.warnings.push(`pas encore de schéma (prévu au jalon ${rule.pendingMilestone})`);
      parsed.set(f, { kind: rule.kind, data });
      continue;
    }
    const res = rule.schema.safeParse(data);
    if (!res.success) rep.errors.push(z.prettifyError(res.error));
    else parsed.set(f, { kind: rule.kind, data: res.data });
  }

  // --- Vérifications croisées ---------------------------------------------------------------
  const knownSources = new Set<string>();
  for (const { kind, data } of parsed.values()) {
    if (kind === "sources") for (const s of (data as SourcesFile).sources) knownSources.add(s.id);
  }
  const byFile = new Map(reports.map((r) => [join(root, r.file), r]));
  for (const [f, { kind, data }] of parsed) {
    const rep = byFile.get(f)!;
    const refs: { id: string; path: string }[] = [];
    collectSourceRefs(data, "", refs);
    for (const r of refs) if (!knownSources.has(r.id)) rep.errors.push(`source inconnue « ${r.id} » (${r.path})`);

    if (kind === "scenario") {
      const s = data as ScenarioFile;
      const dir = dirname(f);
      if (!existsSync(join(dir, "sources.json"))) rep.errors.push("sources.json manquant dans le dossier du scénario");
      if (!existsSync(join(dir, s.map.terrain))) rep.warnings.push(`terrain « ${s.map.terrain} » absent (prévu au jalon 1)`);
      for (const side of Object.values(s.sides)) {
        if (!existsSync(join(dir, side.aiPlan))) rep.warnings.push(`plan d'IA « ${side.aiPlan} » absent (prévu au jalon 7)`);
      }
      for (const side of ["de", "su"]) {
        if (!existsSync(join(dir, `oob.${side}.json`))) rep.errors.push(`oob.${side}.json absent`);
      }
      checkScenarioGeo(dir, s, byFile, parsed, rep);
    }
  }

  for (const r of reports) r.ok = r.errors.length === 0;
  return {
    files: reports,
    errors: reports.reduce((n, r) => n + r.errors.length, 0),
    warnings: reports.reduce((n, r) => n + r.warnings.length, 0),
  };
}
